const express = require('express');
const { query } = require('../db');
const { asyncHandler } = require('../utils/helpers');
const { authenticate, requireRole } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate, requireRole('STUDENT'));

// All routes here are implicitly scoped to req.user.studentId — a student can
// only ever see their own data, never another student's, regardless of what
// ids they might guess or pass.

router.get('/me', asyncHandler(async (req, res) => {
  if (!req.user.studentId) return res.status(404).json({ error: 'No student profile linked to this account' });
  const studentRes = await query('SELECT * FROM students WHERE id = $1', [req.user.studentId]);
  if (!studentRes.rows.length) return res.status(404).json({ error: 'Student profile not found' });
  const orgRes = await query('SELECT name, phone, email, address FROM organizations WHERE id = $1', [studentRes.rows[0].orgId]);
  res.json({ ...studentRes.rows[0], consultancy: orgRes.rows[0] });
}));

router.get('/documents', asyncHandler(async (req, res) => {
  const result = await query('SELECT * FROM document_items WHERE student_id = $1 ORDER BY created_at ASC', [req.user.studentId]);
  res.json(result.rows);
}));

router.get('/applications', asyncHandler(async (req, res) => {
  const result = await query(
    `SELECT a.*, i.name as institution_name, i.country as institution_country FROM applications a
     JOIN institutions i ON i.id = a.institution_id WHERE a.student_id = $1 ORDER BY a.created_at DESC`,
    [req.user.studentId]
  );
  const apps = result.rows;
  for (const app of apps) {
    const visaStages = await query('SELECT * FROM visa_stages WHERE application_id = $1 ORDER BY stage_type ASC', [app.id]);
    app.visaStages = visaStages.rows;
  }
  res.json(apps);
}));

router.get('/payments', asyncHandler(async (req, res) => {
  const result = await query(
    `SELECT p.*, i.invoice_number, i.pdf_path FROM payments p LEFT JOIN invoices i ON i.payment_id = p.id
     WHERE p.student_id = $1 ORDER BY p.paid_at DESC`,
    [req.user.studentId]
  );
  res.json(result.rows);
}));

router.get('/batches', asyncHandler(async (req, res) => {
  const result = await query(
    `SELECT b.*, e.enrolled_at FROM batches b JOIN enrollments e ON e.batch_id = b.id WHERE e.student_id = $1 ORDER BY b.start_date DESC`,
    [req.user.studentId]
  );
  res.json(result.rows);
}));

router.get('/attendance', asyncHandler(async (req, res) => {
  const result = await query(
    `SELECT ar.*, b.name as batch_name FROM attendance_records ar JOIN batches b ON b.id = ar.batch_id
     WHERE ar.student_id = $1 ORDER BY ar.date DESC LIMIT 60`,
    [req.user.studentId]
  );
  res.json(result.rows);
}));

router.get('/mock-results', asyncHandler(async (req, res) => {
  const result = await query(
    `SELECT r.*, mt.title, mt.exam_type, mt.test_date FROM mock_test_results r JOIN mock_tests mt ON mt.id = r.mock_test_id
     WHERE r.student_id = $1 ORDER BY mt.test_date DESC`,
    [req.user.studentId]
  );
  res.json(result.rows);
}));

module.exports = router;
