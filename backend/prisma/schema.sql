-- Pravas CRM — full schema (multi-tenant education consultancy SaaS)
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ============= PLATFORM / TENANCY =============

CREATE TABLE organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  pan_number TEXT,
  address TEXT,
  phone TEXT,
  email TEXT,
  logo_url TEXT,
  plan TEXT NOT NULL DEFAULT 'TRIAL' CHECK (plan IN ('TRIAL','STARTER','GROWTH','AGENCY_NETWORK')),
  trial_ends_at TIMESTAMPTZ,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('SUPER_ADMIN','ORG_ADMIN','COUNSELOR','SUB_AGENT','STUDENT')),
  phone TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(org_id, email)
);
CREATE INDEX idx_users_org ON users(org_id);

-- ============= PHASE 1: LEAD MANAGEMENT & ENQUIRY CRM =============

CREATE TABLE leads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT,
  source TEXT NOT NULL CHECK (source IN ('FACEBOOK_ADS','INSTAGRAM','WEBSITE_FORM','WALK_IN','REFERRAL','SUB_AGENT','OTHER')),
  destination_country TEXT NOT NULL,
  course_interest TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'NEW' CHECK (status IN ('NEW','CONTACTED','QUALIFIED','APPLICATION_STARTED','CONVERTED','LOST')),
  assigned_counselor_id UUID REFERENCES users(id),
  notes TEXT,
  submitted_by_sub_agent_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_leads_org_status ON leads(org_id, status);
CREATE INDEX idx_leads_org_dest ON leads(org_id, destination_country);

CREATE TABLE follow_ups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id UUID NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  channel TEXT NOT NULL CHECK (channel IN ('CALL','SMS','WHATSAPP','EMAIL','IN_PERSON')),
  scheduled_at TIMESTAMPTZ NOT NULL,
  completed_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','DONE','MISSED')),
  notes TEXT,
  owner_id UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_followups_lead ON follow_ups(lead_id);
CREATE INDEX idx_followups_sched ON follow_ups(scheduled_at);

-- ============= STUDENT =============

CREATE TABLE students (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  lead_id UUID UNIQUE REFERENCES leads(id),
  user_id UUID UNIQUE REFERENCES users(id),
  name TEXT NOT NULL,
  email TEXT,
  phone TEXT NOT NULL,
  dob DATE,
  passport_number TEXT,
  address TEXT,
  destination_country TEXT,
  course_interest TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_students_org ON students(org_id);

-- ============= PHASE 2: TEST PREP =============

CREATE TABLE batches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  exam_type TEXT NOT NULL CHECK (exam_type IN ('IELTS','PTE','TOEFL','JLPT','OTHER')),
  shift TEXT NOT NULL CHECK (shift IN ('MORNING','DAY','EVENING')),
  trainer_name TEXT NOT NULL,
  room_name TEXT NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE,
  capacity INT NOT NULL DEFAULT 20,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_batches_org ON batches(org_id);

CREATE TABLE enrollments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id UUID NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  enrolled_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(batch_id, student_id)
);

CREATE TABLE attendance_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id UUID NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('PRESENT','ABSENT','LATE')),
  checked_in_at TIMESTAMPTZ,
  check_in_code TEXT,
  UNIQUE(batch_id, student_id, date)
);
CREATE INDEX idx_attendance_batch_date ON attendance_records(batch_id, date);

CREATE TABLE mock_tests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  batch_id UUID REFERENCES batches(id),
  exam_type TEXT NOT NULL CHECK (exam_type IN ('IELTS','PTE','TOEFL','JLPT','OTHER')),
  title TEXT NOT NULL,
  test_date DATE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_mocktests_org ON mock_tests(org_id);

CREATE TABLE mock_test_results (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  mock_test_id UUID NOT NULL REFERENCES mock_tests(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  score_breakdown JSONB NOT NULL DEFAULT '{}',
  overall_score NUMERIC NOT NULL,
  ready_for_exam BOOLEAN NOT NULL DEFAULT false,
  notes TEXT,
  graded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(mock_test_id, student_id)
);

-- ============= PHASE 3: APPLICATION & DOCUMENTATION PIPELINE =============

CREATE TABLE document_type_configs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  label TEXT NOT NULL,
  required BOOLEAN NOT NULL DEFAULT true,
  UNIQUE(org_id, code)
);

CREATE TABLE institutions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  country TEXT NOT NULL,
  commission_percent NUMERIC,
  commission_flat_npr NUMERIC,
  intake_deadlines JSONB DEFAULT '[]',
  contact_name TEXT,
  contact_email TEXT,
  contact_phone TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_institutions_org ON institutions(org_id);

CREATE TABLE applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  institution_id UUID NOT NULL REFERENCES institutions(id),
  course_name TEXT NOT NULL,
  intake TEXT NOT NULL,
  stage TEXT NOT NULL DEFAULT 'PREPARING_DOCS' CHECK (stage IN ('PREPARING_DOCS','APPLIED','CONDITIONAL_OFFER','UNCONDITIONAL_OFFER','VISA_IN_PROGRESS','VISA_APPROVED','ENROLLED','REJECTED','WITHDRAWN')),
  assigned_counselor_id UUID REFERENCES users(id),
  tuition_fee_quoted NUMERIC,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_apps_student ON applications(student_id);
CREATE INDEX idx_apps_institution ON applications(institution_id);
CREATE INDEX idx_apps_stage ON applications(stage);

CREATE TABLE document_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  application_id UUID REFERENCES applications(id),
  type_code TEXT NOT NULL,
  label TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','UPLOADED','VERIFIED','REJECTED')),
  file_url TEXT,
  uploaded_at TIMESTAMPTZ,
  verified_at TIMESTAMPTZ,
  rejection_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_docs_student ON document_items(student_id);
CREATE INDEX idx_docs_application ON document_items(application_id);

CREATE TABLE visa_stages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id UUID NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  stage_type TEXT NOT NULL CHECK (stage_type IN ('FINANCIAL_DOCUMENTATION','MEDICAL_CHECK','BIOMETRICS','VISA_LODGEMENT','VISA_DECISION')),
  status TEXT NOT NULL DEFAULT 'NOT_STARTED' CHECK (status IN ('NOT_STARTED','IN_PROGRESS','COMPLETED','BLOCKED')),
  due_date DATE,
  completed_at TIMESTAMPTZ,
  notes TEXT
);
CREATE INDEX idx_visastages_app ON visa_stages(application_id);

-- ============= PHASE 4: PARTNER & UNIVERSITY MANAGEMENT (PRM) =============

CREATE TABLE sub_agents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id UUID UNIQUE REFERENCES users(id),
  name TEXT NOT NULL,
  region TEXT NOT NULL CHECK (region IN ('KATHMANDU','POKHARA','CHITWAN','ITAHARI','BIRATNAGAR','BUTWAL','OTHER')),
  phone TEXT NOT NULL,
  email TEXT,
  commission_rate NUMERIC NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_subagents_org ON sub_agents(org_id);

CREATE TABLE sub_agent_students (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sub_agent_id UUID NOT NULL REFERENCES sub_agents(id) ON DELETE CASCADE,
  student_id UUID UNIQUE NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE commission_payouts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id UUID NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  sub_agent_id UUID REFERENCES sub_agents(id),
  amount_npr NUMERIC NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','APPROVED','PAID')),
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_payouts_subagent ON commission_payouts(sub_agent_id);

-- ============= PHASE 5: ACCOUNTS, BILLING & NPR INVOICING =============

CREATE TABLE payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('TUITION_DEPOSIT','TRANSLATION_FEE','PROCESSING_FEE','TEST_PREP_FEE','APPLICATION_FEE','OTHER')),
  amount_npr NUMERIC NOT NULL,
  method TEXT NOT NULL CHECK (method IN ('CASH','BANK_TRANSFER','ESEWA','KHALTI','CARD','OTHER')),
  receipt_number TEXT NOT NULL,
  paid_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  notes TEXT
);
CREATE INDEX idx_payments_org ON payments(org_id);
CREATE INDEX idx_payments_student ON payments(student_id);

CREATE TABLE invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  payment_id UUID UNIQUE NOT NULL REFERENCES payments(id) ON DELETE CASCADE,
  invoice_number TEXT NOT NULL,
  pan_number TEXT,
  subtotal_npr NUMERIC NOT NULL,
  vat_percent NUMERIC NOT NULL DEFAULT 13,
  vat_amount_npr NUMERIC NOT NULL,
  total_npr NUMERIC NOT NULL,
  issued_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  pdf_path TEXT,
  UNIQUE(org_id, invoice_number)
);
CREATE INDEX idx_invoices_org ON invoices(org_id);

-- ============= PHASE 6: COMMUNICATION & AUTOMATION ENGINE =============

CREATE TABLE message_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  recipient_name TEXT NOT NULL,
  recipient_contact TEXT NOT NULL,
  channel TEXT NOT NULL CHECK (channel IN ('SMS','WHATSAPP','EMAIL')),
  template_code TEXT NOT NULL,
  content TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'QUEUED' CHECK (status IN ('QUEUED','SENT','FAILED','SIMULATED')),
  sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_msglogs_org_created ON message_logs(org_id, created_at);

CREATE TABLE automation_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  trigger TEXT NOT NULL CHECK (trigger IN ('DOCUMENT_MISSING','VISA_STAGE_UPDATE','CLASS_TIME_CHANGE','FOLLOW_UP_DUE','PAYMENT_DUE')),
  channel TEXT NOT NULL CHECK (channel IN ('SMS','WHATSAPP','EMAIL')),
  template_code TEXT NOT NULL,
  message_template TEXT NOT NULL,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_autorules_org ON automation_rules(org_id);

-- ============= AUTH SUPPORT =============

CREATE TABLE password_resets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_password_resets_user ON password_resets(user_id);
CREATE INDEX idx_password_resets_token ON password_resets(token_hash);
