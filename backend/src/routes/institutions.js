const express = require('express');
const { query } = require('../db');
const { asyncHandler } = require('../utils/helpers');
const { authenticate, scopedOrgId } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate);

// ---- Institutions ----
router.get('/institutions', asyncHandler(async (req, res) => {
  const orgId = scopedOrgId(req);
  const { country } = req.query;
  const params = [orgId];
  let sql = 'SELECT * FROM institutions WHERE org_id = $1';
  if (country) { params.push(country); sql += ` AND country = $${params.length}`; }
  sql += ' ORDER BY name ASC';
  const result = await query(sql, params);
  res.json(result.rows);
}));

router.post('/institutions', asyncHandler(async (req, res) => {
  const orgId = scopedOrgId(req);
  const { name, country, commissionPercent, commissionFlatNpr, intakeDeadlines, contactName, contactEmail, contactPhone, notes } = req.body;
  if (!name || !country) return res.status(400).json({ error: 'name and country are required' });
  const result = await query(
    `INSERT INTO institutions (org_id, name, country, commission_percent, commission_flat_npr, intake_deadlines, contact_name, contact_email, contact_phone, notes)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
    [orgId, name, country, commissionPercent || null, commissionFlatNpr || null, JSON.stringify(intakeDeadlines || []), contactName || null, contactEmail || null, contactPhone || null, notes || null]
  );
  res.status(201).json(result.rows[0]);
}));

router.patch('/institutions/:id', asyncHandler(async (req, res) => {
  const orgId = scopedOrgId(req);
  const fields = { name: 'name', country: 'country', commissionPercent: 'commission_percent', commissionFlatNpr: 'commission_flat_npr', contactName: 'contact_name', contactEmail: 'contact_email', contactPhone: 'contact_phone', notes: 'notes' };
  const sets = []; const params = [];
  for (const [k, col] of Object.entries(fields)) {
    if (req.body[k] !== undefined) { params.push(req.body[k]); sets.push(`${col} = $${params.length}`); }
  }
  if (req.body.intakeDeadlines !== undefined) { params.push(JSON.stringify(req.body.intakeDeadlines)); sets.push(`intake_deadlines = $${params.length}`); }
  if (!sets.length) return res.status(400).json({ error: 'Nothing to update' });
  params.push(req.params.id, orgId);
  const result = await query(`UPDATE institutions SET ${sets.join(', ')} WHERE id = $${params.length - 1} AND org_id = $${params.length} RETURNING *`, params);
  if (!result.rows.length) return res.status(404).json({ error: 'Not found' });
  res.json(result.rows[0]);
}));

// ---- Sub-agent network ----
router.get('/sub-agents', asyncHandler(async (req, res) => {
  const orgId = scopedOrgId(req);
  const result = await query(
    `SELECT sa.*, 
       (SELECT COUNT(*) FROM sub_agent_students sas WHERE sas.sub_agent_id = sa.id) as students_submitted,
       (SELECT COALESCE(SUM(cp.amount_npr),0) FROM commission_payouts cp WHERE cp.sub_agent_id = sa.id AND cp.status = 'PAID') as total_paid_npr,
       (SELECT COALESCE(SUM(cp.amount_npr),0) FROM commission_payouts cp WHERE cp.sub_agent_id = sa.id AND cp.status != 'PAID') as total_pending_npr
     FROM sub_agents sa WHERE sa.org_id = $1 ORDER BY sa.created_at DESC`,
    [orgId]
  );
  res.json(result.rows);
}));

router.post('/sub-agents', asyncHandler(async (req, res) => {
  const orgId = scopedOrgId(req);
  const { name, region, phone, email, commissionRate } = req.body;
  if (!name || !region || !phone) return res.status(400).json({ error: 'name, region, phone are required' });
  const result = await query(
    `INSERT INTO sub_agents (org_id, name, region, phone, email, commission_rate) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    [orgId, name, region, phone, email || null, commissionRate || 0]
  );
  res.status(201).json(result.rows[0]);
}));

// Sub-agent submits a student file from a regional branch (Pokhara, Chitwan, Itahari, ...)
router.post('/sub-agents/:id/submit-student', asyncHandler(async (req, res) => {
  const orgId = scopedOrgId(req);
  const { name, phone, email, destinationCountry, courseInterest } = req.body;
  if (!name || !phone) return res.status(400).json({ error: 'name and phone required' });
  const studentRes = await query(
    `INSERT INTO students (org_id, name, phone, email, destination_country, course_interest) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    [orgId, name, phone, email || null, destinationCountry || null, courseInterest || null]
  );
  await query('INSERT INTO sub_agent_students (sub_agent_id, student_id) VALUES ($1,$2)', [req.params.id, studentRes.rows[0].id]);
  const docTypes = await query('SELECT * FROM document_type_configs WHERE org_id = $1', [orgId]);
  for (const dt of docTypes.rows) {
    await query('INSERT INTO document_items (student_id, type_code, label) VALUES ($1,$2,$3)', [studentRes.rows[0].id, dt.code, dt.label]);
  }
  res.status(201).json(studentRes.rows[0]);
}));

// ---- Commission payouts (triggered once a student's application reaches ENROLLED) ----
router.post('/commissions', asyncHandler(async (req, res) => {
  const { applicationId, subAgentId, amountNpr } = req.body;
  if (!applicationId || !amountNpr) return res.status(400).json({ error: 'applicationId and amountNpr are required' });
  const result = await query(
    `INSERT INTO commission_payouts (application_id, sub_agent_id, amount_npr) VALUES ($1,$2,$3) RETURNING *`,
    [applicationId, subAgentId || null, amountNpr]
  );
  res.status(201).json(result.rows[0]);
}));

router.get('/commissions', asyncHandler(async (req, res) => {
  const orgId = scopedOrgId(req);
  const result = await query(
    `SELECT cp.*, sa.name as sub_agent_name, s.name as student_name, i.name as institution_name FROM commission_payouts cp
     JOIN applications a ON a.id = cp.application_id
     JOIN students s ON s.id = a.student_id
     JOIN institutions i ON i.id = a.institution_id
     LEFT JOIN sub_agents sa ON sa.id = cp.sub_agent_id
     WHERE s.org_id = $1 ORDER BY cp.created_at DESC`,
    [orgId]
  );
  res.json(result.rows);
}));

router.patch('/commissions/:id', asyncHandler(async (req, res) => {
  const { status } = req.body;
  if (!['PENDING', 'APPROVED', 'PAID'].includes(status)) return res.status(400).json({ error: 'Invalid status' });
  const result = await query(
    `UPDATE commission_payouts SET status = $1, paid_at = CASE WHEN $1 = 'PAID' THEN now() ELSE paid_at END WHERE id = $2 RETURNING *`,
    [status, req.params.id]
  );
  if (!result.rows.length) return res.status(404).json({ error: 'Not found' });
  res.json(result.rows[0]);
}));

module.exports = router;
