const express = require('express');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const rateLimit = require('express-rate-limit');
const { query } = require('../db');
const { asyncHandler } = require('../utils/helpers');
const { authenticate } = require('../middleware/auth');
const { logAutomationMessage } = require('../services/automation');

const router = express.Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many attempts. Please try again in a few minutes.' },
});

async function sign(user) {
  const payload = { id: user.id, orgId: user.orgId, role: user.role, name: user.name, email: user.email };
  if (user.role === 'STUDENT') {
    const studentRes = await query('SELECT id FROM students WHERE user_id = $1', [user.id]);
    payload.studentId = studentRes.rows[0]?.id || null;
  }
  return jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: '7d' });
}

function slugify(name) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') + '-' + Math.random().toString(36).slice(2, 6);
}

// Self-serve signup: a new consultancy registers -> creates Organization + ORG_ADMIN user
router.post('/signup-org', authLimiter, asyncHandler(async (req, res) => {
  const { consultancyName, adminName, email, password, phone, panNumber } = req.body;
  if (!consultancyName || !adminName || !email || !password) {
    return res.status(400).json({ error: 'consultancyName, adminName, email, password are required' });
  }
  const existing = await query('SELECT id FROM users WHERE email = $1', [email]);
  if (existing.rows.length) return res.status(409).json({ error: 'Email already registered' });

  const slug = slugify(consultancyName);
  const trialEndsAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
  const orgResult = await query(
    `INSERT INTO organizations (name, slug, phone, pan_number, plan, trial_ends_at)
     VALUES ($1,$2,$3,$4,'TRIAL',$5) RETURNING *`,
    [consultancyName, slug, phone || null, panNumber || null, trialEndsAt]
  );
  const org = orgResult.rows[0];

  const passwordHash = await bcrypt.hash(password, 10);
  const userResult = await query(
    `INSERT INTO users (org_id, name, email, password_hash, role, phone)
     VALUES ($1,$2,$3,$4,'ORG_ADMIN',$5) RETURNING *`,
    [org.id, adminName, email, passwordHash, phone || null]
  );
  const user = userResult.rows[0];

  // seed sensible default document checklist + automation rule templates for the new org
  const defaultDocs = [
    ['TRANSCRIPT', 'Academic Transcripts'], ['IELTS_SCORE', 'IELTS/PTE Scorecard'],
    ['PASSPORT', 'Passport'], ['SOP', 'Statement of Purpose'],
    ['FINANCIAL', 'Financial/Tax Clearance Documents'], ['POLICE_REPORT', 'Police Report'],
  ];
  for (const [code, label] of defaultDocs) {
    await query('INSERT INTO document_type_configs (org_id, code, label) VALUES ($1,$2,$3)', [org.id, code, label]);
  }

  const token = await sign({ id: user.id, orgId: org.id, role: user.role, name: user.name, email: user.email });
  res.status(201).json({ token, user: { id: user.id, name: user.name, email: user.email, role: user.role }, organization: org });
}));

// Login accepts either an email or (for students) a phone number as `identifier`.
// `email` is still accepted as an alias for backwards compatibility with the staff login form.
router.post('/login', authLimiter, asyncHandler(async (req, res) => {
  const identifier = (req.body.identifier || req.body.email || '').trim();
  const { password } = req.body;
  if (!identifier || !password) return res.status(400).json({ error: 'identifier and password are required' });

  let userRow = null;
  const byEmail = await query('SELECT * FROM users WHERE email = $1 AND is_active = true', [identifier]);
  if (byEmail.rows.length) {
    userRow = byEmail.rows[0];
  } else {
    // fall back to phone lookup via the linked student record (student portal convenience)
    const byPhone = await query(
      `SELECT u.* FROM users u JOIN students s ON s.user_id = u.id WHERE s.phone = $1 AND u.is_active = true`,
      [identifier]
    );
    if (byPhone.rows.length) userRow = byPhone.rows[0];
  }

  if (!userRow) return res.status(401).json({ error: 'Invalid credentials' });
  const ok = await bcrypt.compare(password, userRow.passwordHash);
  if (!ok) return res.status(401).json({ error: 'Invalid credentials' });

  const token = await sign(userRow);
  res.json({ token, user: { id: userRow.id, name: userRow.name, email: userRow.email, role: userRow.role, orgId: userRow.orgId } });
}));

router.get('/me', authenticate, asyncHandler(async (req, res) => {
  const result = await query('SELECT id, org_id, name, email, role, phone FROM users WHERE id = $1', [req.user.id]);
  if (!result.rows.length) return res.status(404).json({ error: 'User not found' });
  let organization = null;
  if (result.rows[0].orgId) {
    const orgRes = await query('SELECT * FROM organizations WHERE id = $1', [result.rows[0].orgId]);
    organization = orgRes.rows[0] || null;
  }
  res.json({ user: { ...result.rows[0], studentId: req.user.studentId || null }, organization });
}));

// Org admin creates staff (counselors, sub-agents) under their tenant
router.post('/staff', authenticate, asyncHandler(async (req, res) => {
  if (!['ORG_ADMIN', 'SUPER_ADMIN'].includes(req.user.role)) return res.status(403).json({ error: 'Only org admins can add staff' });
  const { name, email, password, role, phone } = req.body;
  if (!['COUNSELOR', 'SUB_AGENT', 'ORG_ADMIN'].includes(role)) return res.status(400).json({ error: 'Invalid role' });
  const passwordHash = await bcrypt.hash(password || 'changeme123', 10);
  const result = await query(
    `INSERT INTO users (org_id, name, email, password_hash, role, phone) VALUES ($1,$2,$3,$4,$5,$6)
     RETURNING id, org_id, name, email, role, phone, is_active, created_at`,
    [req.user.orgId, name, email, passwordHash, role, phone || null]
  );
  const staff = result.rows[0];
  if (role === 'SUB_AGENT') {
    await query('INSERT INTO sub_agents (org_id, user_id, name, region, phone, email) VALUES ($1,$2,$3,$4,$5,$6)',
      [req.user.orgId, staff.id, name, req.body.region || 'OTHER', phone || '', email]);
  }
  res.status(201).json(staff);
}));

router.get('/staff', authenticate, asyncHandler(async (req, res) => {
  const result = await query('SELECT id, name, email, role, phone, is_active, created_at FROM users WHERE org_id = $1 ORDER BY created_at DESC', [req.user.orgId]);
  res.json(result.rows);
}));

// ---- Password reset ----

router.post('/forgot-password', authLimiter, asyncHandler(async (req, res) => {
  const { email } = req.body;
  // Always respond success-shaped, whether or not the email exists, to avoid leaking which emails are registered.
  if (!email) return res.status(400).json({ error: 'email is required' });
  const userRes = await query('SELECT * FROM users WHERE email = $1 AND is_active = true', [email]);
  if (userRes.rows.length) {
    const user = userRes.rows[0];
    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour
    await query('INSERT INTO password_resets (user_id, token_hash, expires_at) VALUES ($1,$2,$3)', [user.id, tokenHash, expiresAt]);

    const resetUrl = `${process.env.APP_URL || 'http://localhost:5173'}/reset-password?token=${rawToken}`;
    await logAutomationMessage({
      orgId: user.orgId,
      recipientName: user.name,
      recipientContact: user.email,
      channel: 'EMAIL',
      templateCode: 'PASSWORD_RESET',
      content: `Hi ${user.name}, reset your Pravas CRM password here (valid 1 hour): ${resetUrl}`,
    });
  }
  res.json({ message: 'If that email is registered, a reset link has been sent.' });
}));

router.post('/reset-password', authLimiter, asyncHandler(async (req, res) => {
  const { token, newPassword } = req.body;
  if (!token || !newPassword) return res.status(400).json({ error: 'token and newPassword are required' });
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const resetRes = await query(
    `SELECT * FROM password_resets WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now()`,
    [tokenHash]
  );
  if (!resetRes.rows.length) return res.status(400).json({ error: 'Invalid or expired reset link' });
  const reset = resetRes.rows[0];
  const passwordHash = await bcrypt.hash(newPassword, 10);
  await query('UPDATE users SET password_hash = $1 WHERE id = $2', [passwordHash, reset.userId]);
  await query('UPDATE password_resets SET used_at = now() WHERE id = $1', [reset.id]);
  res.json({ message: 'Password updated — you can now log in.' });
}));

module.exports = router;
