const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { query } = require('../db');
const { asyncHandler } = require('../utils/helpers');
const { authenticate, scopedOrgId, requireRole } = require('../middleware/auth');
const { fireTrigger } = require('../services/automation');

const router = express.Router();
router.use(authenticate);

const uploadDir = path.resolve(process.env.UPLOAD_DIR || './uploads');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => cb(null, `${Date.now()}-${file.originalname.replace(/[^a-zA-Z0-9.\-_]/g, '_')}`),
});
const upload = multer({ storage, limits: { fileSize: 15 * 1024 * 1024 } });

// Returns true if the requester may act on this student record: staff within
// the same org, or the student themself (portal self-service).
async function canAccessStudent(req, studentId) {
  if (req.user.role === 'STUDENT') return req.user.studentId === studentId;
  const orgId = scopedOrgId(req);
  const result = await query('SELECT id FROM students WHERE id = $1 AND org_id = $2', [studentId, orgId]);
  return result.rows.length > 0;
}

router.get('/', requireRole('ORG_ADMIN', 'COUNSELOR', 'SUPER_ADMIN'), asyncHandler(async (req, res) => {
  const orgId = scopedOrgId(req);
  const result = await query(
    `SELECT s.*, 
       (SELECT COUNT(*) FROM document_items d WHERE d.student_id = s.id AND d.status = 'VERIFIED') as docs_verified,
       (SELECT COUNT(*) FROM document_items d WHERE d.student_id = s.id) as docs_total
     FROM students s WHERE s.org_id = $1 ORDER BY s.created_at DESC`,
    [orgId]
  );
  res.json(result.rows);
}));

router.get('/:id', requireRole('ORG_ADMIN', 'COUNSELOR', 'SUPER_ADMIN'), asyncHandler(async (req, res) => {
  const orgId = scopedOrgId(req);
  const studentRes = await query('SELECT * FROM students WHERE id = $1 AND org_id = $2', [req.params.id, orgId]);
  if (!studentRes.rows.length) return res.status(404).json({ error: 'Student not found' });
  const documents = await query('SELECT * FROM document_items WHERE student_id = $1 ORDER BY created_at ASC', [req.params.id]);
  const applications = await query(
    `SELECT a.*, i.name as institution_name, i.country as institution_country FROM applications a
     JOIN institutions i ON i.id = a.institution_id WHERE a.student_id = $1 ORDER BY a.created_at DESC`,
    [req.params.id]
  );
  const payments = await query('SELECT * FROM payments WHERE student_id = $1 ORDER BY paid_at DESC', [req.params.id]);
  res.json({ ...studentRes.rows[0], documents: documents.rows, applications: applications.rows, payments: payments.rows });
}));

router.post('/', requireRole('ORG_ADMIN', 'COUNSELOR', 'SUPER_ADMIN'), asyncHandler(async (req, res) => {
  const orgId = scopedOrgId(req);
  const { name, email, phone, dob, passportNumber, address, destinationCountry, courseInterest } = req.body;
  if (!name || !phone) return res.status(400).json({ error: 'name and phone are required' });
  const result = await query(
    `INSERT INTO students (org_id, name, email, phone, dob, passport_number, address, destination_country, course_interest)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
    [orgId, name, email || null, phone, dob || null, passportNumber || null, address || null, destinationCountry || null, courseInterest || null]
  );
  const student = result.rows[0];
  const docTypes = await query('SELECT * FROM document_type_configs WHERE org_id = $1', [orgId]);
  for (const dt of docTypes.rows) {
    await query('INSERT INTO document_items (student_id, type_code, label) VALUES ($1,$2,$3)', [student.id, dt.code, dt.label]);
  }
  res.status(201).json(student);
}));

// ---- Document checklist (student portal + counselor verification) ----

// Upload a file against a checklist item — used by both the Student Portal (self-upload)
// and staff (uploading on behalf of a walk-in student without portal access).
router.post('/:id/documents/:docItemId/upload', upload.single('file'), asyncHandler(async (req, res) => {
  const allowed = await canAccessStudent(req, req.params.id);
  if (!allowed) return res.status(403).json({ error: 'Not authorized for this student record' });
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
  const fileUrl = `/uploads/${req.file.filename}`;
  const result = await query(
    `UPDATE document_items SET status = 'UPLOADED', file_url = $1, uploaded_at = now()
     WHERE id = $2 AND student_id = $3 RETURNING *`,
    [fileUrl, req.params.docItemId, req.params.id]
  );
  if (!result.rows.length) return res.status(404).json({ error: 'Document checklist item not found' });
  res.json(result.rows[0]);
}));

// Counselor verifies or rejects an uploaded document
router.patch('/:id/documents/:docItemId', requireRole('ORG_ADMIN', 'COUNSELOR', 'SUPER_ADMIN'), asyncHandler(async (req, res) => {
  const orgId = scopedOrgId(req);
  const studentRes = await query('SELECT * FROM students WHERE id = $1 AND org_id = $2', [req.params.id, orgId]);
  if (!studentRes.rows.length) return res.status(404).json({ error: 'Student not found' });
  const { status, rejectionReason } = req.body;
  if (!['VERIFIED', 'REJECTED', 'PENDING'].includes(status)) return res.status(400).json({ error: 'Invalid status' });
  const result = await query(
    `UPDATE document_items SET status = $1, verified_at = CASE WHEN $1 = 'VERIFIED' THEN now() ELSE verified_at END,
      rejection_reason = $2 WHERE id = $3 AND student_id = $4 RETURNING *`,
    [status, rejectionReason || null, req.params.docItemId, req.params.id]
  );
  if (!result.rows.length) return res.status(404).json({ error: 'Not found' });

  if (status === 'REJECTED') {
    const studentRes = await query('SELECT * FROM students WHERE id = $1', [req.params.id]);
    const student = studentRes.rows[0];
    await fireTrigger({
      orgId: student.orgId,
      trigger: 'DOCUMENT_MISSING',
      recipient: { name: student.name, phone: student.phone, email: student.email },
      vars: { studentName: student.name, docLabel: result.rows[0].label, reason: rejectionReason || 'see portal for details' },
    });
  }
  res.json(result.rows[0]);
}));

// Add an ad-hoc extra document requirement to a student's checklist
router.post('/:id/documents', requireRole('ORG_ADMIN', 'COUNSELOR', 'SUPER_ADMIN'), asyncHandler(async (req, res) => {
  const { typeCode, label, applicationId } = req.body;
  if (!typeCode || !label) return res.status(400).json({ error: 'typeCode and label required' });
  const result = await query(
    `INSERT INTO document_items (student_id, application_id, type_code, label) VALUES ($1,$2,$3,$4) RETURNING *`,
    [req.params.id, applicationId || null, typeCode, label]
  );
  res.status(201).json(result.rows[0]);
}));

// ---- Student portal access ----

// Staff grants a student login access to the Student Portal. Returns the
// generated temporary password once — share it with the student via SMS/WhatsApp/in person.
router.post('/:id/portal-access', requireRole('ORG_ADMIN', 'COUNSELOR', 'SUPER_ADMIN'), asyncHandler(async (req, res) => {
  const orgId = scopedOrgId(req);
  const studentRes = await query('SELECT * FROM students WHERE id = $1 AND org_id = $2', [req.params.id, orgId]);
  if (!studentRes.rows.length) return res.status(404).json({ error: 'Student not found' });
  const student = studentRes.rows[0];

  if (student.userId) {
    return res.status(409).json({ error: 'This student already has portal access. Use the reset-password flow to issue a new password.' });
  }

  // Students log in with phone or email; email is only required if you want them
  // resetting their own password later via email (otherwise staff resets it for them).
  const loginEmail = student.email || `${student.phone}@portal.local`;
  const tempPassword = crypto.randomBytes(4).toString('hex');
  const passwordHash = await bcrypt.hash(tempPassword, 10);

  const userRes = await query(
    `INSERT INTO users (org_id, name, email, password_hash, role, phone) VALUES ($1,$2,$3,$4,'STUDENT',$5) RETURNING *`,
    [orgId, student.name, loginEmail, passwordHash, student.phone]
  );
  await query('UPDATE students SET user_id = $1 WHERE id = $2', [userRes.rows[0].id, student.id]);

  res.status(201).json({
    message: 'Portal access created.',
    loginIdentifier: student.phone,
    loginEmailFallback: student.email || null,
    temporaryPassword: tempPassword,
  });
}));

// Staff resets an existing portal user's password directly — useful since many
// students don't have a real email to use the self-service forgot-password flow.
router.post('/:id/portal-access/reset', requireRole('ORG_ADMIN', 'COUNSELOR', 'SUPER_ADMIN'), asyncHandler(async (req, res) => {
  const orgId = scopedOrgId(req);
  const studentRes = await query('SELECT * FROM students WHERE id = $1 AND org_id = $2', [req.params.id, orgId]);
  if (!studentRes.rows.length) return res.status(404).json({ error: 'Student not found' });
  const student = studentRes.rows[0];
  if (!student.userId) return res.status(404).json({ error: 'This student does not have portal access yet.' });

  const tempPassword = crypto.randomBytes(4).toString('hex');
  const passwordHash = await bcrypt.hash(tempPassword, 10);
  await query('UPDATE users SET password_hash = $1 WHERE id = $2', [passwordHash, student.userId]);

  res.json({ message: 'Password reset.', loginIdentifier: student.phone, temporaryPassword: tempPassword });
}));

module.exports = router;
