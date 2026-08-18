const express = require('express');
const { query } = require('../db');
const { asyncHandler } = require('../utils/helpers');
const { authenticate, scopedOrgId } = require('../middleware/auth');
const { fireTrigger } = require('../services/automation');

const router = express.Router();
router.use(authenticate);

const VISA_STAGE_TYPES = ['FINANCIAL_DOCUMENTATION', 'MEDICAL_CHECK', 'BIOMETRICS', 'VISA_LODGEMENT', 'VISA_DECISION'];

// Kanban board data: all applications for the org grouped by stage
router.get('/board', asyncHandler(async (req, res) => {
  const orgId = scopedOrgId(req);
  const result = await query(
    `SELECT a.*, s.name as student_name, s.phone as student_phone, i.name as institution_name, i.country as institution_country,
            u.name as counselor_name
     FROM applications a
     JOIN students s ON s.id = a.student_id
     JOIN institutions i ON i.id = a.institution_id
     LEFT JOIN users u ON u.id = a.assigned_counselor_id
     WHERE s.org_id = $1 ORDER BY a.updated_at DESC`,
    [orgId]
  );
  const stages = ['PREPARING_DOCS', 'APPLIED', 'CONDITIONAL_OFFER', 'UNCONDITIONAL_OFFER', 'VISA_IN_PROGRESS', 'VISA_APPROVED', 'ENROLLED', 'REJECTED', 'WITHDRAWN'];
  const board = Object.fromEntries(stages.map(s => [s, []]));
  for (const app of result.rows) board[app.stage].push(app);
  res.json(board);
}));

router.post('/', asyncHandler(async (req, res) => {
  const { studentId, institutionId, courseName, intake, assignedCounselorId, tuitionFeeQuoted } = req.body;
  if (!studentId || !institutionId || !courseName || !intake) {
    return res.status(400).json({ error: 'studentId, institutionId, courseName, intake are required' });
  }
  const result = await query(
    `INSERT INTO applications (student_id, institution_id, course_name, intake, assigned_counselor_id, tuition_fee_quoted)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    [studentId, institutionId, courseName, intake, assignedCounselorId || null, tuitionFeeQuoted || null]
  );
  res.status(201).json(result.rows[0]);
}));

// Move an application card to a new stage (drag-and-drop kanban action)
router.patch('/:id/stage', asyncHandler(async (req, res) => {
  const { stage } = req.body;
  const valid = ['PREPARING_DOCS', 'APPLIED', 'CONDITIONAL_OFFER', 'UNCONDITIONAL_OFFER', 'VISA_IN_PROGRESS', 'VISA_APPROVED', 'ENROLLED', 'REJECTED', 'WITHDRAWN'];
  if (!valid.includes(stage)) return res.status(400).json({ error: 'Invalid stage' });

  const result = await query(`UPDATE applications SET stage = $1, updated_at = now() WHERE id = $2 RETURNING *`, [stage, req.params.id]);
  if (!result.rows.length) return res.status(404).json({ error: 'Application not found' });
  const app = result.rows[0];

  // Entering VISA_IN_PROGRESS auto-creates the 5-stage visa tracker if not already present
  if (stage === 'VISA_IN_PROGRESS') {
    const existing = await query('SELECT * FROM visa_stages WHERE application_id = $1', [app.id]);
    if (!existing.rows.length) {
      for (const stageType of VISA_STAGE_TYPES) {
        await query('INSERT INTO visa_stages (application_id, stage_type) VALUES ($1,$2)', [app.id, stageType]);
      }
    }
  }

  const studentRes = await query('SELECT * FROM students WHERE id = $1', [app.studentId]);
  const student = studentRes.rows[0];
  await fireTrigger({
    orgId: student.orgId,
    trigger: 'VISA_STAGE_UPDATE',
    recipient: { name: student.name, phone: student.phone, email: student.email },
    vars: { studentName: student.name, stage: stage.replace(/_/g, ' ') },
  });

  res.json(app);
}));

router.get('/:id', asyncHandler(async (req, res) => {
  const appRes = await query(
    `SELECT a.*, s.name as student_name, i.name as institution_name FROM applications a
     JOIN students s ON s.id = a.student_id JOIN institutions i ON i.id = a.institution_id WHERE a.id = $1`,
    [req.params.id]
  );
  if (!appRes.rows.length) return res.status(404).json({ error: 'Not found' });
  const visaStages = await query('SELECT * FROM visa_stages WHERE application_id = $1 ORDER BY stage_type ASC', [req.params.id]);
  const documents = await query('SELECT * FROM document_items WHERE application_id = $1', [req.params.id]);
  res.json({ ...appRes.rows[0], visaStages: visaStages.rows, documents: documents.rows });
}));

// ---- Visa stage tracker ----

router.patch('/visa-stages/:stageId', asyncHandler(async (req, res) => {
  const { status, dueDate, notes } = req.body;
  const sets = [];
  const params = [];
  if (status) { params.push(status); sets.push(`status = $${params.length}`); if (status === 'COMPLETED') sets.push('completed_at = now()'); }
  if (dueDate !== undefined) { params.push(dueDate); sets.push(`due_date = $${params.length}`); }
  if (notes !== undefined) { params.push(notes); sets.push(`notes = $${params.length}`); }
  if (!sets.length) return res.status(400).json({ error: 'Nothing to update' });
  params.push(req.params.stageId);
  const result = await query(`UPDATE visa_stages SET ${sets.join(', ')} WHERE id = $${params.length} RETURNING *`, params);
  if (!result.rows.length) return res.status(404).json({ error: 'Not found' });
  res.json(result.rows[0]);
}));

module.exports = router;
