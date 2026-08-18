const express = require('express');
const { query } = require('../db');
const { asyncHandler } = require('../utils/helpers');
const { authenticate, scopedOrgId } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate);

// List + filter leads (by destination, course, status, source, assigned counselor)
router.get('/', asyncHandler(async (req, res) => {
  const orgId = scopedOrgId(req);
  const { destinationCountry, courseInterest, status, source, assignedCounselorId } = req.query;
  const clauses = ['l.org_id = $1'];
  const params = [orgId];
  if (destinationCountry) { params.push(destinationCountry); clauses.push(`l.destination_country = $${params.length}`); }
  if (courseInterest) { params.push(`%${courseInterest}%`); clauses.push(`l.course_interest ILIKE $${params.length}`); }
  if (status) { params.push(status); clauses.push(`l.status = $${params.length}`); }
  if (source) { params.push(source); clauses.push(`l.source = $${params.length}`); }
  if (assignedCounselorId) { params.push(assignedCounselorId); clauses.push(`l.assigned_counselor_id = $${params.length}`); }
  const sql = `SELECT l.*, u.name as counselor_name FROM leads l LEFT JOIN users u ON u.id = l.assigned_counselor_id
               WHERE ${clauses.join(' AND ')} ORDER BY l.created_at DESC`;
  const result = await query(sql, params);
  res.json(result.rows);
}));

// Create lead — this is the omnichannel capture endpoint. Website forms and
// walk-in reception both post here; source distinguishes them. Facebook/Instagram
// Lead Ads would hit /webhooks/facebook-leads (see webhooks.js) which normalizes
// into the same insert.
router.post('/', asyncHandler(async (req, res) => {
  const orgId = scopedOrgId(req);
  const { name, phone, email, source, destinationCountry, courseInterest, notes, assignedCounselorId } = req.body;
  if (!name || !phone || !source || !destinationCountry || !courseInterest) {
    return res.status(400).json({ error: 'name, phone, source, destinationCountry, courseInterest are required' });
  }
  let counselorId = assignedCounselorId || null;
  if (!counselorId) counselorId = await autoAssignCounselor(orgId);

  const result = await query(
    `INSERT INTO leads (org_id, name, phone, email, source, destination_country, course_interest, notes, assigned_counselor_id)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
    [orgId, name, phone, email || null, source, destinationCountry, courseInterest, notes || null, counselorId]
  );
  const lead = result.rows[0];

  // auto-schedule first follow-up call for tomorrow
  const scheduledAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
  await query(
    `INSERT INTO follow_ups (lead_id, channel, scheduled_at, owner_id, notes) VALUES ($1,'CALL',$2,$3,'Initial enquiry follow-up')`,
    [lead.id, scheduledAt, counselorId]
  );

  res.status(201).json(lead);
}));

async function autoAssignCounselor(orgId) {
  // simple round-robin: counselor with fewest currently-open leads
  const result = await query(
    `SELECT u.id FROM users u
     LEFT JOIN leads l ON l.assigned_counselor_id = u.id AND l.status NOT IN ('CONVERTED','LOST')
     WHERE u.org_id = $1 AND u.role = 'COUNSELOR' AND u.is_active = true
     GROUP BY u.id ORDER BY COUNT(l.id) ASC LIMIT 1`,
    [orgId]
  );
  return result.rows[0]?.id || null;
}

router.get('/:id', asyncHandler(async (req, res) => {
  const orgId = scopedOrgId(req);
  const leadRes = await query('SELECT * FROM leads WHERE id = $1 AND org_id = $2', [req.params.id, orgId]);
  if (!leadRes.rows.length) return res.status(404).json({ error: 'Lead not found' });
  const followUps = await query('SELECT * FROM follow_ups WHERE lead_id = $1 ORDER BY scheduled_at ASC', [req.params.id]);
  res.json({ ...leadRes.rows[0], followUps: followUps.rows });
}));

router.patch('/:id', asyncHandler(async (req, res) => {
  const orgId = scopedOrgId(req);
  const allowed = ['name', 'phone', 'email', 'status', 'assignedCounselorId', 'notes', 'destinationCountry', 'courseInterest'];
  const colMap = { assignedCounselorId: 'assigned_counselor_id', destinationCountry: 'destination_country', courseInterest: 'course_interest' };
  const sets = [];
  const params = [];
  for (const key of allowed) {
    if (req.body[key] !== undefined) {
      params.push(req.body[key]);
      sets.push(`${colMap[key] || key} = $${params.length}`);
    }
  }
  if (!sets.length) return res.status(400).json({ error: 'No valid fields to update' });
  sets.push('updated_at = now()');
  params.push(req.params.id, orgId);
  const sql = `UPDATE leads SET ${sets.join(', ')} WHERE id = $${params.length - 1} AND org_id = $${params.length} RETURNING *`;
  const result = await query(sql, params);
  if (!result.rows.length) return res.status(404).json({ error: 'Lead not found' });
  res.json(result.rows[0]);
}));

// Convert a qualified lead into a Student record (bridges Phase 1 -> Phase 3)
router.post('/:id/convert', asyncHandler(async (req, res) => {
  const orgId = scopedOrgId(req);
  const leadRes = await query('SELECT * FROM leads WHERE id = $1 AND org_id = $2', [req.params.id, orgId]);
  if (!leadRes.rows.length) return res.status(404).json({ error: 'Lead not found' });
  const lead = leadRes.rows[0];

  const existing = await query('SELECT * FROM students WHERE lead_id = $1', [lead.id]);
  if (existing.rows.length) return res.status(200).json(existing.rows[0]);

  const studentRes = await query(
    `INSERT INTO students (org_id, lead_id, name, email, phone, destination_country, course_interest)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    [orgId, lead.id, lead.name, lead.email, lead.phone, lead.destinationCountry, lead.courseInterest]
  );
  await query(`UPDATE leads SET status = 'CONVERTED', updated_at = now() WHERE id = $1`, [lead.id]);

  // seed the document checklist for this student from org's configured doc types
  const docTypes = await query('SELECT * FROM document_type_configs WHERE org_id = $1', [orgId]);
  for (const dt of docTypes.rows) {
    await query('INSERT INTO document_items (student_id, type_code, label) VALUES ($1,$2,$3)',
      [studentRes.rows[0].id, dt.code, dt.label]);
  }

  res.status(201).json(studentRes.rows[0]);
}));

// ---- Follow-ups ----

router.post('/:id/follow-ups', asyncHandler(async (req, res) => {
  const { channel, scheduledAt, notes, ownerId } = req.body;
  if (!channel || !scheduledAt) return res.status(400).json({ error: 'channel and scheduledAt are required' });
  const result = await query(
    `INSERT INTO follow_ups (lead_id, channel, scheduled_at, notes, owner_id) VALUES ($1,$2,$3,$4,$5) RETURNING *`,
    [req.params.id, channel, scheduledAt, notes || null, ownerId || req.user.id]
  );
  res.status(201).json(result.rows[0]);
}));

router.patch('/follow-ups/:followUpId', asyncHandler(async (req, res) => {
  const { status, notes } = req.body;
  const sets = [];
  const params = [];
  if (status) { params.push(status); sets.push(`status = $${params.length}`); if (status === 'DONE') sets.push('completed_at = now()'); }
  if (notes !== undefined) { params.push(notes); sets.push(`notes = $${params.length}`); }
  if (!sets.length) return res.status(400).json({ error: 'Nothing to update' });
  params.push(req.params.followUpId);
  const result = await query(`UPDATE follow_ups SET ${sets.join(', ')} WHERE id = $${params.length} RETURNING *`, params);
  res.json(result.rows[0]);
}));

// Due/overdue follow-ups for the counselor dashboard widget & SMS/WhatsApp trigger
router.get('/follow-ups/due', asyncHandler(async (req, res) => {
  const orgId = scopedOrgId(req);
  const result = await query(
    `SELECT f.*, l.name as lead_name, l.phone as lead_phone FROM follow_ups f
     JOIN leads l ON l.id = f.lead_id
     WHERE l.org_id = $1 AND f.status = 'PENDING' AND f.scheduled_at <= now() + interval '1 day'
     ORDER BY f.scheduled_at ASC`,
    [orgId]
  );
  res.json(result.rows);
}));

module.exports = router;
