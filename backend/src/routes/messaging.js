const express = require('express');
const { query } = require('../db');
const { asyncHandler } = require('../utils/helpers');
const { authenticate, scopedOrgId } = require('../middleware/auth');
const { logAutomationMessage } = require('../services/automation');

const router = express.Router();
router.use(authenticate);

router.get('/logs', asyncHandler(async (req, res) => {
  const orgId = scopedOrgId(req);
  const { channel } = req.query;
  const params = [orgId];
  let sql = 'SELECT * FROM message_logs WHERE org_id = $1';
  if (channel) { params.push(channel); sql += ` AND channel = $${params.length}`; }
  sql += ' ORDER BY created_at DESC LIMIT 200';
  const result = await query(sql, params);
  res.json(result.rows);
}));

// Manual send (or bulk send to a filtered list of recipients) — e.g. "remind everyone
// missing IELTS scores" from the counselor's dashboard.
router.post('/send', asyncHandler(async (req, res) => {
  const orgId = scopedOrgId(req);
  const { recipients, channel, templateCode, content } = req.body;
  if (!Array.isArray(recipients) || !recipients.length || !channel || !content) {
    return res.status(400).json({ error: 'recipients[], channel, content are required' });
  }
  const logs = [];
  for (const r of recipients) {
    const log = await logAutomationMessage({
      orgId, recipientName: r.name, recipientContact: r.contact, channel, templateCode: templateCode || 'MANUAL', content,
    });
    logs.push(log);
  }
  res.status(201).json(logs);
}));

// ---- Automation rules ----
router.get('/automation-rules', asyncHandler(async (req, res) => {
  const orgId = scopedOrgId(req);
  const result = await query('SELECT * FROM automation_rules WHERE org_id = $1 ORDER BY created_at DESC', [orgId]);
  res.json(result.rows);
}));

router.post('/automation-rules', asyncHandler(async (req, res) => {
  const orgId = scopedOrgId(req);
  const { trigger, channel, templateCode, messageTemplate } = req.body;
  if (!trigger || !channel || !messageTemplate) return res.status(400).json({ error: 'trigger, channel, messageTemplate required' });
  const result = await query(
    `INSERT INTO automation_rules (org_id, trigger, channel, template_code, message_template) VALUES ($1,$2,$3,$4,$5) RETURNING *`,
    [orgId, trigger, channel, templateCode || trigger, messageTemplate]
  );
  res.status(201).json(result.rows[0]);
}));

router.patch('/automation-rules/:id', asyncHandler(async (req, res) => {
  const { active, messageTemplate } = req.body;
  const sets = []; const params = [];
  if (active !== undefined) { params.push(active); sets.push(`active = $${params.length}`); }
  if (messageTemplate !== undefined) { params.push(messageTemplate); sets.push(`message_template = $${params.length}`); }
  if (!sets.length) return res.status(400).json({ error: 'Nothing to update' });
  params.push(req.params.id);
  const result = await query(`UPDATE automation_rules SET ${sets.join(', ')} WHERE id = $${params.length} RETURNING *`, params);
  if (!result.rows.length) return res.status(404).json({ error: 'Not found' });
  res.json(result.rows[0]);
}));

module.exports = router;
