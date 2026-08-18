const express = require('express');
const crypto = require('crypto');
const rateLimit = require('express-rate-limit');
const { query } = require('../db');
const { asyncHandler } = require('../utils/helpers');
const { authenticate, scopedOrgId } = require('../middleware/auth');
const { fireTrigger } = require('../services/automation');

const router = express.Router();

// Student self-check-in is intentionally public (no login) — the security is
// physical presence plus knowledge of that day's rotating code, the same
// model as any classroom QR check-in kiosk. It must be registered before the
// router.use(authenticate) below so it isn't gated behind a staff session.
const checkinLimiter = rateLimit({ windowMs: 5 * 60 * 1000, limit: 20, standardHeaders: true, legacyHeaders: false });
router.post('/:id/attendance/check-in', checkinLimiter, asyncHandler(async (req, res) => {
  const { studentId, code } = req.body;
  const today = new Date().toISOString().slice(0, 10);
  const expected = crypto.createHash('sha256').update(`${req.params.id}-${today}`).digest('hex').slice(0, 8).toUpperCase();
  if (code !== expected) return res.status(400).json({ error: 'Invalid or expired check-in code' });
  const result = await query(
    `INSERT INTO attendance_records (batch_id, student_id, date, status, checked_in_at, check_in_code)
     VALUES ($1,$2,$3,'PRESENT',now(),$4)
     ON CONFLICT (batch_id, student_id, date) DO UPDATE SET status = 'PRESENT', checked_in_at = now()
     RETURNING *`,
    [req.params.id, studentId, today, code]
  );
  res.json(result.rows[0]);
}));

router.use(authenticate);

// ---- Batches (shift timings, trainer, room) ----
router.get('/', asyncHandler(async (req, res) => {
  const orgId = scopedOrgId(req);
  const result = await query(
    `SELECT b.*, (SELECT COUNT(*) FROM enrollments e WHERE e.batch_id = b.id) as enrolled_count
     FROM batches b WHERE b.org_id = $1 ORDER BY b.start_date DESC`,
    [orgId]
  );
  res.json(result.rows);
}));

router.post('/', asyncHandler(async (req, res) => {
  const orgId = scopedOrgId(req);
  const { name, examType, shift, trainerName, roomName, startDate, endDate, capacity } = req.body;
  if (!name || !examType || !shift || !trainerName || !roomName || !startDate) {
    return res.status(400).json({ error: 'name, examType, shift, trainerName, roomName, startDate are required' });
  }
  const result = await query(
    `INSERT INTO batches (org_id, name, exam_type, shift, trainer_name, room_name, start_date, end_date, capacity)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
    [orgId, name, examType, shift, trainerName, roomName, startDate, endDate || null, capacity || 20]
  );
  res.status(201).json(result.rows[0]);
}));

// Reschedule a batch (room/shift/trainer change) — fires CLASS_TIME_CHANGE alerts to all enrolled students
router.patch('/:id', asyncHandler(async (req, res) => {
  const orgId = scopedOrgId(req);
  const fields = { shift: 'shift', roomName: 'room_name', trainerName: 'trainer_name', startDate: 'start_date', endDate: 'end_date', capacity: 'capacity' };
  const sets = []; const params = [];
  for (const [k, col] of Object.entries(fields)) {
    if (req.body[k] !== undefined) { params.push(req.body[k]); sets.push(`${col} = $${params.length}`); }
  }
  if (!sets.length) return res.status(400).json({ error: 'Nothing to update' });
  params.push(req.params.id, orgId);
  const result = await query(`UPDATE batches SET ${sets.join(', ')} WHERE id = $${params.length - 1} AND org_id = $${params.length} RETURNING *`, params);
  if (!result.rows.length) return res.status(404).json({ error: 'Not found' });
  const batch = result.rows[0];

  if (req.body.shift || req.body.roomName || req.body.startDate) {
    const studentsRes = await query(
      `SELECT s.* FROM students s JOIN enrollments e ON e.student_id = s.id WHERE e.batch_id = $1`,
      [batch.id]
    );
    for (const student of studentsRes.rows) {
      await fireTrigger({
        orgId, trigger: 'CLASS_TIME_CHANGE', recipient: { name: student.name, phone: student.phone, email: student.email },
        vars: { studentName: student.name, batchName: batch.name, shift: batch.shift, room: batch.roomName },
      });
    }
  }
  res.json(batch);
}));

router.post('/:id/enroll', asyncHandler(async (req, res) => {
  const { studentId } = req.body;
  if (!studentId) return res.status(400).json({ error: 'studentId required' });
  const result = await query(
    `INSERT INTO enrollments (batch_id, student_id) VALUES ($1,$2) ON CONFLICT (batch_id, student_id) DO NOTHING RETURNING *`,
    [req.params.id, studentId]
  );
  res.status(201).json(result.rows[0] || { message: 'Already enrolled' });
}));

router.get('/:id/roster', asyncHandler(async (req, res) => {
  const result = await query(
    `SELECT s.id, s.name, s.phone, e.enrolled_at FROM students s JOIN enrollments e ON e.student_id = s.id WHERE e.batch_id = $1`,
    [req.params.id]
  );
  res.json(result.rows);
}));

// ---- Digital attendance (QR / code check-in) ----

// Generates today's rotating check-in code for a batch — displayed as a QR on the classroom screen
router.get('/:id/attendance/today-code', asyncHandler(async (req, res) => {
  const code = crypto.createHash('sha256').update(`${req.params.id}-${new Date().toISOString().slice(0, 10)}`).digest('hex').slice(0, 8).toUpperCase();
  res.json({ code, date: new Date().toISOString().slice(0, 10) });
}));

// Counselor/trainer manual attendance marking (for students without phones, or corrections)
router.post('/:id/attendance/mark', asyncHandler(async (req, res) => {
  const { studentId, date, status } = req.body;
  if (!studentId || !date || !status) return res.status(400).json({ error: 'studentId, date, status required' });
  const result = await query(
    `INSERT INTO attendance_records (batch_id, student_id, date, status) VALUES ($1,$2,$3,$4)
     ON CONFLICT (batch_id, student_id, date) DO UPDATE SET status = $4 RETURNING *`,
    [req.params.id, studentId, date, status]
  );
  res.json(result.rows[0]);
}));

router.get('/:id/attendance', asyncHandler(async (req, res) => {
  const { date } = req.query;
  const params = [req.params.id];
  let sql = `SELECT ar.*, s.name as student_name FROM attendance_records ar JOIN students s ON s.id = ar.student_id WHERE ar.batch_id = $1`;
  if (date) { params.push(date); sql += ` AND ar.date = $${params.length}`; }
  sql += ' ORDER BY ar.date DESC';
  const result = await query(sql, params);
  res.json(result.rows);
}));

// ---- Mock tests ----

router.get('/mock-tests/list', asyncHandler(async (req, res) => {
  const orgId = scopedOrgId(req);
  const result = await query('SELECT * FROM mock_tests WHERE org_id = $1 ORDER BY test_date DESC', [orgId]);
  res.json(result.rows);
}));

router.post('/mock-tests', asyncHandler(async (req, res) => {
  const orgId = scopedOrgId(req);
  const { batchId, examType, title, testDate } = req.body;
  if (!examType || !title || !testDate) return res.status(400).json({ error: 'examType, title, testDate required' });
  const result = await query(
    `INSERT INTO mock_tests (org_id, batch_id, exam_type, title, test_date) VALUES ($1,$2,$3,$4,$5) RETURNING *`,
    [orgId, batchId || null, examType, title, testDate]
  );
  res.status(201).json(result.rows[0]);
}));

router.post('/mock-tests/:id/results', asyncHandler(async (req, res) => {
  const { studentId, scoreBreakdown, overallScore, readyForExam, notes } = req.body;
  if (!studentId || overallScore === undefined) return res.status(400).json({ error: 'studentId and overallScore required' });
  const result = await query(
    `INSERT INTO mock_test_results (mock_test_id, student_id, score_breakdown, overall_score, ready_for_exam, notes)
     VALUES ($1,$2,$3,$4,$5,$6)
     ON CONFLICT (mock_test_id, student_id) DO UPDATE SET score_breakdown = $3, overall_score = $4, ready_for_exam = $5, notes = $6, graded_at = now()
     RETURNING *`,
    [req.params.id, studentId, JSON.stringify(scoreBreakdown || {}), overallScore, readyForExam || false, notes || null]
  );
  res.status(201).json(result.rows[0]);
}));

router.get('/mock-tests/:id/results', asyncHandler(async (req, res) => {
  const result = await query(
    `SELECT r.*, s.name as student_name FROM mock_test_results r JOIN students s ON s.id = r.student_id WHERE mock_test_id = $1 ORDER BY overall_score DESC`,
    [req.params.id]
  );
  res.json(result.rows);
}));

module.exports = router;
