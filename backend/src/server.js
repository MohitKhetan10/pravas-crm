require('dotenv').config();
const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const path = require('path');
const rateLimit = require('express-rate-limit');

const authRoutes = require('./routes/auth');
const leadsRoutes = require('./routes/leads');
const studentsRoutes = require('./routes/students');
const batchesRoutes = require('./routes/batches');
const pipelineRoutes = require('./routes/pipeline');
const institutionsRoutes = require('./routes/institutions');
const billingRoutes = require('./routes/billing');
const messagingRoutes = require('./routes/messaging');
const dashboardRoutes = require('./routes/dashboard');
const webhooksRoutes = require('./routes/webhooks');
const portalRoutes = require('./routes/portal');

const app = express();
app.set('trust proxy', 1);

// CORS_ORIGIN: comma-separated list of allowed origins in production
// (e.g. "https://app.yourdomain.com,https://www.yourdomain.com"). Left unset,
// it allows all origins — fine for local dev and quick demos, but should be
// locked down before handling real customer data.
const corsOrigins = process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',').map((s) => s.trim()) : true;
app.use(cors({ origin: corsOrigins }));
app.use(express.json());
app.use(morgan('dev'));
app.use('/uploads', express.static(path.resolve(process.env.UPLOAD_DIR || './uploads')));

app.get('/api/health', (req, res) => res.json({ ok: true, service: 'pravas-crm-backend' }));

// Generous general limiter as defense-in-depth; tighter limiters are applied
// per-route for auth and public intake endpoints (see auth.js / webhooks.js).
const generalLimiter = rateLimit({ windowMs: 5 * 60 * 1000, limit: 600, standardHeaders: true, legacyHeaders: false });
app.use('/api', generalLimiter);

app.use('/api/auth', authRoutes);
app.use('/api/leads', leadsRoutes);
app.use('/api/students', studentsRoutes);
app.use('/api/batches', batchesRoutes);
app.use('/api/applications', pipelineRoutes);
app.use('/api/prm', institutionsRoutes); // institutions + sub-agents + commissions
app.use('/api/billing', billingRoutes);
app.use('/api/messaging', messagingRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/public', webhooksRoutes); // no-auth intake endpoints
app.use('/api/portal', portalRoutes); // student self-service

// 404
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

// error handler
app.use((err, req, res, next) => {
  console.error(err);
  res.status(err.status || 500).json({ error: err.message || 'Internal server error' });
});

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => console.log(`Pravas CRM backend listening on :${PORT}`));
