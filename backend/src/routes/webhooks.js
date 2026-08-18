const express = require('express');
const rateLimit = require('express-rate-limit');
const { query } = require('../db');
const { asyncHandler } = require('../utils/helpers');

const router = express.Router();

// Public intake endpoints are the most exposed surface (no auth) — keep them tight.
const intakeLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many submissions from this network. Please try again later.' },
});
router.use(intakeLimiter);

/**
 * Public endpoint — embed this as your website's contact form action.
 * No auth: identified purely by orgSlug so each consultancy's site posts here.
 * Example: POST /api/public/website-form/{orgSlug}
 */
router.post('/website-form/:orgSlug', asyncHandler(async (req, res) => {
  const orgRes = await query('SELECT id FROM organizations WHERE slug = $1', [req.params.orgSlug]);
  if (!orgRes.rows.length) return res.status(404).json({ error: 'Unknown organization' });
  const orgId = orgRes.rows[0].id;
  const { name, phone, email, destinationCountry, courseInterest, notes } = req.body;
  if (!name || !phone || !destinationCountry || !courseInterest) {
    return res.status(400).json({ error: 'name, phone, destinationCountry, courseInterest are required' });
  }
  const result = await query(
    `INSERT INTO leads (org_id, name, phone, email, source, destination_country, course_interest, notes)
     VALUES ($1,$2,$3,$4,'WEBSITE_FORM',$5,$6,$7) RETURNING *`,
    [orgId, name, phone, email || null, destinationCountry, courseInterest, notes || null]
  );
  res.status(201).json({ message: 'Thanks — a counselor will contact you shortly.', leadId: result.rows[0].id });
}));

/**
 * Facebook/Instagram Lead Ads webhook receiver.
 * Meta's Graph API verification handshake (GET) + lead payload delivery (POST).
 * To go live: register this URL in your Meta App's Webhooks product, subscribe
 * to the `leadgen` field on your Page, and set FB_VERIFY_TOKEN + FB_PAGE_ACCESS_TOKEN
 * in .env. Until then this route accepts a manually-forwarded payload for testing.
 */
router.get('/facebook-leads', (req, res) => {
  const { 'hub.mode': mode, 'hub.verify_token': token, 'hub.challenge': challenge } = req.query;
  if (mode === 'subscribe' && token === process.env.FB_VERIFY_TOKEN) {
    return res.status(200).send(challenge);
  }
  return res.sendStatus(403);
});

router.post('/facebook-leads', asyncHandler(async (req, res) => {
  // Meta sends { entry: [{ changes: [{ value: { leadgen_id, page_id, ... } }] }] }
  // A production version fetches the full lead via Graph API using leadgen_id.
  // Here we accept an already-normalized payload for easy testing/demo:
  const { orgSlug, name, phone, email, destinationCountry, courseInterest, source } = req.body;
  if (!orgSlug) return res.status(400).json({ error: 'orgSlug required to route the lead to the right consultancy' });
  const orgRes = await query('SELECT id FROM organizations WHERE slug = $1', [orgSlug]);
  if (!orgRes.rows.length) return res.status(404).json({ error: 'Unknown organization' });
  const result = await query(
    `INSERT INTO leads (org_id, name, phone, email, source, destination_country, course_interest)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    [orgRes.rows[0].id, name, phone, email || null, source === 'INSTAGRAM' ? 'INSTAGRAM' : 'FACEBOOK_ADS', destinationCountry || 'Unspecified', courseInterest || 'Unspecified']
  );
  res.status(201).json(result.rows[0]);
}));

module.exports = router;
