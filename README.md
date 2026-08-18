# Pravas CRM — Education Consultancy Operating System

A multi-tenant SaaS CRM for Kathmandu education/visa consultancies, covering all 7 phases:
lead capture → test prep → application & visa pipeline → partner/agent network →
NPR billing & invoicing → automated comms → management analytics — plus a
self-service **Student Portal**.

**Stack:** React 19 + Vite + Tailwind v4 (frontend) · Express + PostgreSQL via raw SQL / `node-postgres` (backend, no ORM).

---

## 1. Local setup

### Prerequisites
- Node.js 20+
- PostgreSQL 14+ running locally (or a connection string to any Postgres instance)

### Backend

```bash
cd backend
cp .env.example .env        # edit DATABASE_URL / JWT_SECRET / APP_URL
npm install

# create the database once:
createdb pravas_crm         # or: psql -c "CREATE DATABASE pravas_crm;"

# apply schema:
psql "$DATABASE_URL" -f prisma/schema.sql

# optional: load realistic demo data (a sample consultancy, leads, students, etc.)
node prisma/seed.js

npm run dev                  # starts on :4000
```

Demo login after seeding: **admin@himalayaglobal.example / demo1234**

### Frontend

```bash
cd frontend
npm install
npm run dev                  # starts on :5173, proxies /api to :4000
```

Open `http://localhost:5173`. The self-serve **Sign up** flow on `/signup` creates a
brand-new consultancy tenant — this is the SaaS onboarding flow your customers would use.
Students log in separately at `/portal/login` using their phone number, once a
counselor has granted them portal access from the Students page.

### Running the automated test suite

```bash
cd backend
createdb pravas_crm_test     # once — a separate DB, never touches your dev/prod data
npm test
```

17 end-to-end tests run against a real Postgres database and a real running server
(no mocking) — covering all 7 phases, tenant isolation, the student portal, and the
password reset flow. The suite drops and rebuilds the `_test` schema on every run, so
it's always safe to re-run.

### Production build

```bash
cd frontend && npm run build   # outputs to frontend/dist — serve as static files
cd backend && npm run dev      # or run behind pm2 / a process manager
```

---

## 2. How multi-tenancy works

Every business table carries an `org_id`. A logged-in user's JWT encodes their `orgId`
and `role`; every query is scoped to that org automatically (`scopedOrgId()` in
`middleware/auth.js`). `SUPER_ADMIN` (you, the platform operator) can pass `?orgId=`
to inspect a specific tenant. There is no cross-tenant data leakage path in the API —
every route filters by `org_id`, and this is asserted directly in the test suite.

Roles: `SUPER_ADMIN` (platform owner) · `ORG_ADMIN` (consultancy MD/manager) ·
`COUNSELOR` · `SUB_AGENT` · `STUDENT`. A `STUDENT`-role user is additionally locked
to their own `studentId` — they cannot list other students, view another student's
documents, or upload against another student's checklist, even if they guess an id
(enforced server-side and covered by tests, not just hidden in the UI).

---

## 3. What's fully built and working

- **Phase 1 — Leads:** manual capture, public website-form endpoint, Facebook/Instagram
  Lead Ads webhook receiver, round-robin auto-assignment, auto-scheduled follow-ups,
  filtering by destination/course/status/source.
- **Phase 2 — Test prep:** batch scheduling (shift/trainer/room), rotating daily
  check-in codes for attendance (a public, no-login self-check-in endpoint — the same
  security model as any classroom QR kiosk), manual attendance override, mock test
  grading with per-skill score breakdown.
- **Phase 3 — Pipeline:** drag-and-drop Kanban board across 9 stages, auto-generated
  5-stage visa tracker, document checklist per student with upload/verify/reject.
- **Phase 4 — PRM:** institution directory with commission structures, regional
  sub-agent network (Pokhara/Chitwan/Itahari/etc.), commission payout tracking.
- **Phase 5 — Billing:** payment recording, auto-generated **PDF invoices** with
  13% VAT correctly back-calculated and your PAN number on the document.
- **Phase 6 — Automation:** every trigger (document rejected, visa stage changed,
  class rescheduled) fires through a rules engine into a full message audit log;
  real email sending via SMTP when configured, graceful simulated-logging fallback
  when not.
- **Phase 7 — Analytics:** conversion funnel, revenue by month, counselor
  productivity, all on the dashboard.
- **Student Portal:** students log in with just their phone number, and see their
  own documents (with self-upload), applications, visa progress, enrolled classes,
  attendance, mock test results, and payment/invoice history — nothing belonging
  to any other student.
- **Auth hardening:** password reset via emailed single-use token, rate limiting
  on auth and public intake endpoints, and a defense-in-depth general API limiter.
- **Automated tests:** 17 end-to-end tests, real database, real server, no mocking.

## 4. What still needs your own accounts (stubbed, not faked)

These integrations are architected with clean seams but need real credentials —
I can't provision third-party business accounts on your behalf:

| Integration | Where it plugs in | What to do |
|---|---|---|
| SMS gateway (Sparrow SMS / Aakash SMS) | `backend/src/services/automation.js` | Add `SMS_API_KEY` to `.env`, replace the `TODO` in `dispatch()` |
| WhatsApp Business Cloud API | same file | Add `WHATSAPP_TOKEN`, replace the `TODO` |
| Facebook/Instagram Lead Ads | `backend/src/routes/webhooks.js` | Register the webhook URL in your Meta App, subscribe to `leadgen` |
| eSewa / Khalti checkout | `Payment.method` currently just *labels* a payment as esewa/khalti — there's no live checkout flow | Add their SDK if you want in-app online payment collection (most consultancies just record the payment after it clears in their bank app, which is what this currently supports) |
| IRD e-billing | `backend/src/routes/billing.js` | This generates correct VAT-inclusive invoices with your PAN, which is what most consultancies need for their own records and client receipts — but formal IRD *e-billing system registration* (if your revenue requires it) is a separate compliance step with an accountant |
| Real email sending | `backend/src/services/automation.js` | Set `SMTP_HOST` / `SMTP_USER` / `SMTP_PASS` / `SMTP_FROM` in `.env` (any SMTP provider — Gmail, SendGrid, Mailgun, your domain host). Until set, emails log as `SIMULATED` instead of failing, so the rest of the product stays testable. |

## 5. Deploying for real customers

- **Database:** AWS RDS for Postgres, or Neon/Supabase/Railway Postgres for less ops overhead.
- **Backend:** any Node host (Railway, Render, Fly.io, or an EC2/ECS box). Set the `.env` vars there — including `APP_URL` so password-reset links point at your real frontend domain.
- **Frontend:** `npm run build` and serve `dist/` from Netlify/Vercel/S3+CloudFront, or serve it from the same Express server as static files.
- **File uploads:** currently local disk (`backend/uploads/`) — swap for S3/GCS before you have multiple backend instances behind a load balancer.
- **Backups:** turn on automated daily backups on whichever managed Postgres you pick — you're holding passports, transcripts, and financial documents.

## 6. Known limitations (be upfront with early customers about these)

- No email verification step on staff signup (an org admin's email is trusted at face value).
- Students without a real email address get a synthetic placeholder (`phone@portal.local`) so login/records still work, but they can't use the email-based password-reset flow — a counselor resets their portal password by re-granting access instead.
- File uploads are stored on local disk, fine for a single backend instance; move to S3/GCS before scaling horizontally.
- No automated frontend tests yet (backend has full end-to-end coverage).
