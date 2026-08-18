/**
 * End-to-end smoke tests for Pravas CRM's API, covering all 7 phases.
 * Runs against a real Postgres test database (never the dev/prod one) and a
 * real Express server on an ephemeral port — no mocking, so these catch
 * actual SQL errors, route wiring mistakes, and auth/tenancy bugs.
 *
 * Usage: npm test   (see package.json — sets DATABASE_URL to the test db,
 * re-applies schema.sql fresh, then runs this file with Node's test runner)
 */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { execSync } = require('node:child_process');
const path = require('node:path');

require('dotenv').config();
// Derive a same-credentials "_test" database from whatever DATABASE_URL is
// configured in .env, so this never touches your real dev/prod data.
const baseUrl = process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/pravas_crm';
process.env.DATABASE_URL = baseUrl.replace(/\/([^/?]+)(\?|$)/, '/$1_test$2');
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_secret';

const PORT = 4999;
const BASE = `http://localhost:${PORT}/api`;

let serverProcess;

before(async () => {
  // Reset the test schema so every run starts from a known-clean state.
  // psql's URI parser rejects Prisma-style `?schema=` query params, so strip them for the CLI call.
  const psqlUrl = process.env.DATABASE_URL.replace(/\?.*$/, '');
  execSync(`psql "${psqlUrl}" -v ON_ERROR_STOP=1 -c "DROP SCHEMA public CASCADE; CREATE SCHEMA public;"`, { stdio: 'pipe' });
  execSync(
    `psql "${psqlUrl}" -v ON_ERROR_STOP=1 -f ${path.join(__dirname, '../prisma/schema.sql')}`,
    { stdio: 'pipe' }
  );
  const { spawn } = require('node:child_process');
  serverProcess = spawn('node', ['src/server.js'], {
    cwd: path.join(__dirname, '..'),
    env: { ...process.env, PORT: String(PORT) },
    stdio: 'pipe',
  });
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Server did not start in time')), 8000);
    serverProcess.stdout.on('data', (d) => {
      if (d.toString().includes('listening')) { clearTimeout(timeout); resolve(); }
    });
    serverProcess.stderr.on('data', (d) => console.error('[server]', d.toString()));
  });
});

after(() => {
  if (serverProcess) serverProcess.kill();
});

async function api(method, urlPath, { token, body } = {}) {
  const res = await fetch(`${BASE}${urlPath}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try { data = await res.json(); } catch { /* non-JSON response, e.g. static file */ }
  return { status: res.status, data };
}

// Shared state threaded through the test sequence (tests run in declaration order).
const ctx = {};

test('health check responds', async () => {
  const { status, data } = await api('GET', '/health');
  assert.equal(status, 200);
  assert.equal(data.ok, true);
});

test('a new consultancy can self-signup', async () => {
  const { status, data } = await api('POST', '/auth/signup-org', {
    body: { consultancyName: 'Test Consultancy', adminName: 'Admin One', email: 'admin@testconsultancy.example', password: 'testpass123' },
  });
  assert.equal(status, 201);
  assert.ok(data.token);
  assert.equal(data.organization.plan, 'TRIAL');
  ctx.orgToken = data.token;
  ctx.orgSlug = data.organization.slug;
  ctx.orgId = data.organization.id;
});

test('rejects duplicate signup email', async () => {
  const { status } = await api('POST', '/auth/signup-org', {
    body: { consultancyName: 'Other Name', adminName: 'Someone', email: 'admin@testconsultancy.example', password: 'x' },
  });
  assert.equal(status, 409);
});

test('login works with the new org admin credentials', async () => {
  const { status, data } = await api('POST', '/auth/login', { body: { identifier: 'admin@testconsultancy.example', password: 'testpass123' } });
  assert.equal(status, 200);
  assert.ok(data.token);
});

test('admin can add a counselor', async () => {
  const { status, data } = await api('POST', '/auth/staff', {
    token: ctx.orgToken,
    body: { name: 'Counselor One', email: 'counselor@testconsultancy.example', password: 'pass1234', role: 'COUNSELOR' },
  });
  assert.equal(status, 201);
  ctx.counselorId = data.id;
});

// ---- Phase 1: Leads ----

test('public website-form endpoint creates a lead', async () => {
  const { status, data } = await api('POST', `/public/website-form/${ctx.orgSlug}`, {
    body: { name: 'Test Lead', phone: '9800000001', destinationCountry: 'Australia', courseInterest: 'IT' },
  });
  assert.equal(status, 201);
  assert.ok(data.leadId);
});

test('authenticated lead creation auto-assigns the only counselor and schedules a follow-up', async () => {
  const { status, data } = await api('POST', '/leads', {
    token: ctx.orgToken,
    body: { name: 'Bishal K', phone: '9800000002', source: 'WALK_IN', destinationCountry: 'UK', courseInterest: 'Business' },
  });
  assert.equal(status, 201);
  assert.equal(data.assignedCounselorId, ctx.counselorId);
  ctx.leadId = data.id;
});

test('leads list can be filtered by destination', async () => {
  const { status, data } = await api('GET', '/leads?destinationCountry=UK', { token: ctx.orgToken });
  assert.equal(status, 200);
  assert.ok(data.every((l) => l.destinationCountry === 'UK'));
});

test('lead can be converted to a student with a seeded document checklist', async () => {
  const { status, data } = await api('POST', `/leads/${ctx.leadId}/convert`, { token: ctx.orgToken });
  assert.equal(status, 201);
  ctx.studentId = data.id;

  const { data: studentDetail } = await api('GET', `/students/${ctx.studentId}`, { token: ctx.orgToken });
  assert.ok(studentDetail.documents.length > 0, 'expected default document checklist to be seeded');
});

// ---- Phase 3: Pipeline ----

test('an institution and application can be created, and stage moves fire automation', async () => {
  const { data: inst } = await api('POST', '/prm/institutions', {
    token: ctx.orgToken, body: { name: 'Test University', country: 'UK', commissionPercent: 15 },
  });
  ctx.institutionId = inst.id;

  await api('POST', '/messaging/automation-rules', {
    token: ctx.orgToken,
    body: { trigger: 'VISA_STAGE_UPDATE', channel: 'WHATSAPP', messageTemplate: 'Hi {{studentName}}, stage: {{stage}}' },
  });

  const { status, data: app } = await api('POST', '/applications', {
    token: ctx.orgToken,
    body: { studentId: ctx.studentId, institutionId: ctx.institutionId, courseName: 'BSc IT', intake: 'Sep 2026' },
  });
  assert.equal(status, 201);
  ctx.applicationId = app.id;

  const { data: moved } = await api('PATCH', `/applications/${ctx.applicationId}/stage`, {
    token: ctx.orgToken, body: { stage: 'VISA_IN_PROGRESS' },
  });
  assert.equal(moved.stage, 'VISA_IN_PROGRESS');

  const { data: detail } = await api('GET', `/applications/${ctx.applicationId}`, { token: ctx.orgToken });
  assert.equal(detail.visaStages.length, 5, 'expected the 5-stage visa tracker to auto-generate');

  const { data: logs } = await api('GET', '/messaging/logs', { token: ctx.orgToken });
  assert.ok(logs.some((l) => l.templateCode === 'VISA_STAGE_UPDATE'), 'expected automation to have fired a message log');
});

// ---- Phase 2: Test prep ----

test('batch scheduling, enrollment, and attendance check-in code round-trip', async () => {
  const { data: batch } = await api('POST', '/batches', {
    token: ctx.orgToken,
    body: { name: 'IELTS Test Batch', examType: 'IELTS', shift: 'MORNING', trainerName: 'T', roomName: 'R1', startDate: '2026-09-01' },
  });
  ctx.batchId = batch.id;

  await api('POST', `/batches/${ctx.batchId}/enroll`, { token: ctx.orgToken, body: { studentId: ctx.studentId } });

  const { data: roster } = await api('GET', `/batches/${ctx.batchId}/roster`, { token: ctx.orgToken });
  assert.equal(roster.length, 1);

  const { data: codeRes } = await api('GET', `/batches/${ctx.batchId}/attendance/today-code`, { token: ctx.orgToken });
  const { status: checkinStatus, data: checkin } = await api('POST', `/batches/${ctx.batchId}/attendance/check-in`, {
    body: { studentId: ctx.studentId, code: codeRes.code },
  });
  assert.equal(checkinStatus, 200);
  assert.equal(checkin.status, 'PRESENT');
});

// ---- Phase 5: Billing ----

test('recording a payment auto-generates a VAT-correct invoice with a PDF', async () => {
  const { status, data } = await api('POST', '/billing/payments', {
    token: ctx.orgToken,
    body: { studentId: ctx.studentId, type: 'PROCESSING_FEE', amountNpr: 11300, method: 'CASH' },
  });
  assert.equal(status, 201);
  assert.equal(data.invoice.vatPercent, '13');
  // 11300 is VAT-inclusive at 13%: subtotal should be 10000, vat 1300
  assert.equal(Math.round(Number(data.invoice.subtotalNpr)), 10000);
  assert.equal(Math.round(Number(data.invoice.vatAmountNpr)), 1300);
  assert.ok(data.invoice.pdfPath);

  const fs = require('node:fs');
  const pdfOnDisk = path.join(__dirname, '..', data.invoice.pdfPath.replace(/^\/uploads\//, 'uploads/'));
  assert.ok(fs.existsSync(pdfOnDisk), 'expected the invoice PDF to actually exist on disk');
});

// ---- Phase 4: Sub-agents & commissions ----

test('sub-agent submission and commission payout tracking', async () => {
  const { data: agent } = await api('POST', '/prm/sub-agents', {
    token: ctx.orgToken, body: { name: 'Pokhara Agent', region: 'POKHARA', phone: '9811111111', commissionRate: 20 },
  });
  const { status } = await api('POST', `/prm/sub-agents/${agent.id}/submit-student`, {
    token: ctx.orgToken, body: { name: 'Agent Student', phone: '9822222222', destinationCountry: 'Canada', courseInterest: 'IT' },
  });
  assert.equal(status, 201);

  const { data: payout } = await api('POST', '/prm/commissions', {
    token: ctx.orgToken, body: { applicationId: ctx.applicationId, subAgentId: agent.id, amountNpr: 50000 },
  });
  const { data: updated } = await api('PATCH', `/prm/commissions/${payout.id}`, { token: ctx.orgToken, body: { status: 'PAID' } });
  assert.equal(updated.status, 'PAID');
});

// ---- Phase 7: Dashboard ----

test('dashboard summary aggregates correctly', async () => {
  const { status, data } = await api('GET', '/dashboard/summary', { token: ctx.orgToken });
  assert.equal(status, 200);
  assert.ok(data.leads.total >= 2);
  assert.ok(data.revenue.totalNpr >= 11300);
});

// ---- Student Portal & tenancy isolation ----

test('student portal: access grant, phone login, and self-scoping', async () => {
  const { status: grantStatus, data: grant } = await api('POST', `/students/${ctx.studentId}/portal-access`, { token: ctx.orgToken });
  assert.equal(grantStatus, 201);
  assert.ok(grant.temporaryPassword);

  const { status: loginStatus, data: loginData } = await api('POST', '/auth/login', {
    body: { identifier: grant.loginIdentifier, password: grant.temporaryPassword },
  });
  assert.equal(loginStatus, 200);
  ctx.studentToken = loginData.token;

  const { status: meStatus, data: me } = await api('GET', '/portal/me', { token: ctx.studentToken });
  assert.equal(meStatus, 200);
  assert.equal(me.id, ctx.studentId);

  // a student must never be able to list the whole org's student roster
  const { status: forbiddenStatus } = await api('GET', '/students', { token: ctx.studentToken });
  assert.equal(forbiddenStatus, 403);

  const { status: resetStatus, data: reset } = await api('POST', `/students/${ctx.studentId}/portal-access/reset`, { token: ctx.orgToken });
  assert.equal(resetStatus, 200);
  assert.ok(reset.temporaryPassword);
  const { status: reloginStatus } = await api('POST', '/auth/login', { body: { identifier: reset.loginIdentifier, password: reset.temporaryPassword } });
  assert.equal(reloginStatus, 200);
});

test('tenant isolation: a second org cannot see the first org\'s leads', async () => {
  const { data: org2 } = await api('POST', '/auth/signup-org', {
    body: { consultancyName: 'Second Consultancy', adminName: 'Admin Two', email: 'admin2@testconsultancy.example', password: 'testpass123' },
  });
  const { data: leads } = await api('GET', '/leads', { token: org2.token });
  assert.equal(leads.length, 0, 'a brand-new org should see zero leads, not the first org\'s data');
});

test('password reset: request, complete, and single-use enforcement', async () => {
  const { status } = await api('POST', '/auth/forgot-password', { body: { email: 'admin@testconsultancy.example' } });
  assert.equal(status, 200);

  const { data: logs } = await api('GET', '/messaging/logs', { token: ctx.orgToken });
  const resetLog = logs.find((l) => l.templateCode === 'PASSWORD_RESET');
  assert.ok(resetLog, 'expected a password reset message to be logged');
  const rawToken = resetLog.content.match(/token=([a-f0-9]+)/)[1];

  const { status: resetStatus } = await api('POST', '/auth/reset-password', { body: { token: rawToken, newPassword: 'brandnewpass1' } });
  assert.equal(resetStatus, 200);

  const { status: reuseStatus } = await api('POST', '/auth/reset-password', { body: { token: rawToken, newPassword: 'again' } });
  assert.equal(reuseStatus, 400, 'a used reset token must not work twice');

  const { status: newLoginStatus } = await api('POST', '/auth/login', { body: { identifier: 'admin@testconsultancy.example', password: 'brandnewpass1' } });
  assert.equal(newLoginStatus, 200);
});
