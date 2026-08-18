const express = require('express');
const { query } = require('../db');
const { asyncHandler } = require('../utils/helpers');
const { authenticate, scopedOrgId } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate);

router.get('/summary', asyncHandler(async (req, res) => {
  const orgId = scopedOrgId(req);

  const [leadsTotal, leadsByStatus, leadsBySource, leadsByDestination,
    studentsTotal, applicationsByStage, visaGranted,
    revenueTotal, revenueByMonth, counselorProductivity, upcomingFollowUps] = await Promise.all([
    query('SELECT COUNT(*) c FROM leads WHERE org_id = $1', [orgId]),
    query('SELECT status, COUNT(*) c FROM leads WHERE org_id = $1 GROUP BY status', [orgId]),
    query('SELECT source, COUNT(*) c FROM leads WHERE org_id = $1 GROUP BY source', [orgId]),
    query('SELECT destination_country, COUNT(*) c FROM leads WHERE org_id = $1 GROUP BY destination_country ORDER BY c DESC', [orgId]),
    query('SELECT COUNT(*) c FROM students WHERE org_id = $1', [orgId]),
    query(
      `SELECT a.stage, COUNT(*) c FROM applications a JOIN students s ON s.id = a.student_id WHERE s.org_id = $1 GROUP BY a.stage`,
      [orgId]
    ),
    query(
      `SELECT COUNT(*) c FROM applications a JOIN students s ON s.id = a.student_id WHERE s.org_id = $1 AND a.stage IN ('VISA_APPROVED','ENROLLED')`,
      [orgId]
    ),
    query('SELECT COALESCE(SUM(amount_npr),0) total FROM payments WHERE org_id = $1', [orgId]),
    query(
      `SELECT to_char(date_trunc('month', paid_at), 'YYYY-MM') AS month, COALESCE(SUM(amount_npr),0) AS total
       FROM payments WHERE org_id = $1 GROUP BY 1 ORDER BY 1 DESC LIMIT 12`,
      [orgId]
    ),
    query(
      `SELECT u.id, u.name,
         COUNT(l.id) FILTER (WHERE l.id IS NOT NULL) as leads_assigned,
         COUNT(l.id) FILTER (WHERE l.status = 'CONVERTED') as leads_converted
       FROM users u LEFT JOIN leads l ON l.assigned_counselor_id = u.id
       WHERE u.org_id = $1 AND u.role = 'COUNSELOR' GROUP BY u.id, u.name`,
      [orgId]
    ),
    query(
      `SELECT COUNT(*) c FROM follow_ups f JOIN leads l ON l.id = f.lead_id
       WHERE l.org_id = $1 AND f.status = 'PENDING' AND f.scheduled_at <= now() + interval '1 day'`,
      [orgId]
    ),
  ]);

  const totalLeads = Number(leadsTotal.rows[0].c);
  const convertedLeads = Number(leadsByStatus.rows.find(r => r.status === 'CONVERTED')?.c || 0);

  res.json({
    leads: {
      total: totalLeads,
      byStatus: leadsByStatus.rows,
      bySource: leadsBySource.rows,
      byDestination: leadsByDestination.rows,
      conversionRatePercent: totalLeads ? Math.round((convertedLeads / totalLeads) * 1000) / 10 : 0,
    },
    students: { total: Number(studentsTotal.rows[0].c) },
    applications: { byStage: applicationsByStage.rows, visaGrantedCount: Number(visaGranted.rows[0].c) },
    revenue: { totalNpr: Number(revenueTotal.rows[0].total), byMonth: revenueByMonth.rows },
    counselorProductivity: counselorProductivity.rows,
    upcomingFollowUpsDue: Number(upcomingFollowUps.rows[0].c),
  });
}));

module.exports = router;
