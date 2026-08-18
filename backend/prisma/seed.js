require('dotenv').config();
const bcrypt = require('bcryptjs');
const { pool, query } = require('../src/db');

async function main() {
  console.log('Seeding demo data...');

  const orgRes = await query(
    `INSERT INTO organizations (name, slug, pan_number, address, phone, email, plan, trial_ends_at)
     VALUES ('Himalaya Global Education', 'himalaya-global-demo', '301234567', 'Putalisadak, Kathmandu', '01-4123456', 'info@himalayaglobal.example', 'GROWTH', now() + interval '14 days')
     RETURNING *`
  );
  const org = orgRes.rows[0];

  const passwordHash = await bcrypt.hash('demo1234', 10);
  const adminRes = await query(
    `INSERT INTO users (org_id, name, email, password_hash, role, phone) VALUES ($1,'Suman Shrestha','admin@himalayaglobal.example',$2,'ORG_ADMIN','9801000001') RETURNING *`,
    [org.id, passwordHash]
  );
  const counselor1 = await query(
    `INSERT INTO users (org_id, name, email, password_hash, role, phone) VALUES ($1,'Anjali Gurung','anjali@himalayaglobal.example',$2,'COUNSELOR','9801000002') RETURNING *`,
    [org.id, passwordHash]
  );
  const counselor2 = await query(
    `INSERT INTO users (org_id, name, email, password_hash, role, phone) VALUES ($1,'Prakash Rai','prakash@himalayaglobal.example',$2,'COUNSELOR','9801000003') RETURNING *`,
    [org.id, passwordHash]
  );

  const defaultDocs = [
    ['TRANSCRIPT', 'Academic Transcripts'], ['IELTS_SCORE', 'IELTS/PTE Scorecard'],
    ['PASSPORT', 'Passport'], ['SOP', 'Statement of Purpose'],
    ['FINANCIAL', 'Financial/Tax Clearance Documents'], ['POLICE_REPORT', 'Police Report'],
  ];
  for (const [code, label] of defaultDocs) {
    await query('INSERT INTO document_type_configs (org_id, code, label) VALUES ($1,$2,$3)', [org.id, code, label]);
  }

  // Institutions
  const institutions = await Promise.all([
    query(`INSERT INTO institutions (org_id, name, country, commission_percent, contact_name, contact_email) VALUES ($1,'Deakin University','Australia',15,'Sarah Lee','sarah@deakin.example') RETURNING *`, [org.id]),
    query(`INSERT INTO institutions (org_id, name, country, commission_percent, contact_name, contact_email) VALUES ($1,'University of Wollongong','Australia',12,'Tom Baker','tom@uow.example') RETURNING *`, [org.id]),
    query(`INSERT INTO institutions (org_id, name, country, commission_percent, contact_name, contact_email) VALUES ($1,'Coventry University','UK',18,'Priya Nair','priya@coventry.example') RETURNING *`, [org.id]),
    query(`INSERT INTO institutions (org_id, name, country, commission_percent, contact_name, contact_email) VALUES ($1,'Conestoga College','Canada',10,'Mike Chen','mike@conestoga.example') RETURNING *`, [org.id]),
  ]);
  const [deakin, uow, coventry, conestoga] = institutions.map(r => r.rows[0]);

  // Sub-agents
  await query(`INSERT INTO sub_agents (org_id, name, region, phone, commission_rate) VALUES ($1,'Pokhara Study Point','POKHARA','061-000111',20)`, [org.id]);
  await query(`INSERT INTO sub_agents (org_id, name, region, phone, commission_rate) VALUES ($1,'Chitwan Overseas Desk','CHITWAN','056-000222',20)`, [org.id]);

  // Leads across sources/destinations/statuses
  const leadSeed = [
    ['Bishal Tamang', '9840000001', 'FACEBOOK_ADS', 'Australia', 'Nursing', 'NEW'],
    ['Sabina Lama', '9840000002', 'INSTAGRAM', 'UK', 'Business', 'CONTACTED'],
    ['Ramesh Thapa', '9840000003', 'WALK_IN', 'Canada', 'IT', 'QUALIFIED'],
    ['Nisha Karki', '9840000004', 'WEBSITE_FORM', 'Australia', 'IT', 'NEW'],
    ['Kiran Magar', '9840000005', 'REFERRAL', 'Japan', 'Language Studies', 'CONTACTED'],
    ['Sujata Poudel', '9840000006', 'FACEBOOK_ADS', 'UK', 'Nursing', 'LOST'],
  ];
  for (const [name, phone, source, dest, course, status] of leadSeed) {
    await query(
      `INSERT INTO leads (org_id, name, phone, source, destination_country, course_interest, status, assigned_counselor_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [org.id, name, phone, source, dest, course, status, Math.random() > 0.5 ? counselor1.rows[0].id : counselor2.rows[0].id]
    );
  }

  // Two converted students with full pipeline
  const s1 = await query(
    `INSERT INTO students (org_id, name, phone, email, destination_country, course_interest) VALUES ($1,'Aarati Basnet','9841112223','aarati@example.com','Australia','Nursing') RETURNING *`,
    [org.id]
  );
  const s2 = await query(
    `INSERT INTO students (org_id, name, phone, email, destination_country, course_interest) VALUES ($1,'Dipesh Karki','9841112224','dipesh@example.com','UK','Business') RETURNING *`,
    [org.id]
  );
  for (const s of [s1.rows[0], s2.rows[0]]) {
    for (const [code, label] of defaultDocs) {
      const status = Math.random() > 0.5 ? 'VERIFIED' : (Math.random() > 0.5 ? 'UPLOADED' : 'PENDING');
      await query('INSERT INTO document_items (student_id, type_code, label, status) VALUES ($1,$2,$3,$4)', [s.id, code, label, status]);
    }
  }

  const app1 = await query(
    `INSERT INTO applications (student_id, institution_id, course_name, intake, stage, assigned_counselor_id, tuition_fee_quoted)
     VALUES ($1,$2,'Bachelor of Nursing','Feb 2027','VISA_IN_PROGRESS',$3,1850000) RETURNING *`,
    [s1.rows[0].id, deakin.id, counselor1.rows[0].id]
  );
  for (const st of ['FINANCIAL_DOCUMENTATION', 'MEDICAL_CHECK', 'BIOMETRICS', 'VISA_LODGEMENT', 'VISA_DECISION']) {
    const status = st === 'FINANCIAL_DOCUMENTATION' ? 'COMPLETED' : (st === 'MEDICAL_CHECK' ? 'IN_PROGRESS' : 'NOT_STARTED');
    await query('INSERT INTO visa_stages (application_id, stage_type, status) VALUES ($1,$2,$3)', [app1.rows[0].id, st, status]);
  }

  await query(
    `INSERT INTO applications (student_id, institution_id, course_name, intake, stage, assigned_counselor_id, tuition_fee_quoted)
     VALUES ($1,$2,'BA (Hons) Business Management','Sep 2026','APPLIED',$3,1400000)`,
    [s2.rows[0].id, coventry.id, counselor2.rows[0].id]
  );

  // Payments + invoices for s1
  const payRes = await query(
    `INSERT INTO payments (org_id, student_id, type, amount_npr, method, receipt_number)
     VALUES ($1,$2,'PROCESSING_FEE',35000,'BANK_TRANSFER','RCP-DEMO-0001') RETURNING *`,
    [org.id, s1.rows[0].id]
  );
  await query(
    `INSERT INTO invoices (org_id, payment_id, invoice_number, pan_number, subtotal_npr, vat_percent, vat_amount_npr, total_npr)
     VALUES ($1,$2,'INV-2026-00001',$3,30973.45,13,4026.55,35000)`,
    [org.id, payRes.rows[0].id, org.panNumber]
  );

  // Batches
  const batch1 = await query(
    `INSERT INTO batches (org_id, name, exam_type, shift, trainer_name, room_name, start_date, capacity)
     VALUES ($1,'IELTS Morning Batch A','IELTS','MORNING','Sarita Adhikari','Room 201','2026-08-01',20) RETURNING *`,
    [org.id]
  );
  await query('INSERT INTO enrollments (batch_id, student_id) VALUES ($1,$2)', [batch1.rows[0].id, s1.rows[0].id]);
  await query('INSERT INTO enrollments (batch_id, student_id) VALUES ($1,$2)', [batch1.rows[0].id, s2.rows[0].id]);

  const mock1 = await query(
    `INSERT INTO mock_tests (org_id, batch_id, exam_type, title, test_date) VALUES ($1,$2,'IELTS','Mock Test #3','2026-08-10') RETURNING *`,
    [org.id, batch1.rows[0].id]
  );
  await query(
    `INSERT INTO mock_test_results (mock_test_id, student_id, score_breakdown, overall_score, ready_for_exam)
     VALUES ($1,$2,'{"listening":7,"reading":6.5,"writing":6,"speaking":6.5}',6.5,true)`,
    [mock1.rows[0].id, s1.rows[0].id]
  );

  // Automation rules
  const rules = [
    ['DOCUMENT_MISSING', 'SMS', 'Hi {{studentName}}, your document "{{docLabel}}" was rejected: {{reason}}. Please re-upload via your student portal.'],
    ['VISA_STAGE_UPDATE', 'WHATSAPP', 'Hi {{studentName}}, your visa application has moved to stage: {{stage}}. We will update you as it progresses.'],
    ['CLASS_TIME_CHANGE', 'SMS', 'Hi {{studentName}}, your class "{{batchName}}" schedule has changed. New shift: {{shift}}, Room: {{room}}.'],
  ];
  for (const [trigger, channel, template] of rules) {
    await query('INSERT INTO automation_rules (org_id, trigger, channel, template_code, message_template) VALUES ($1,$2,$3,$4,$5)', [org.id, trigger, channel, trigger, template]);
  }

  console.log('---------------------------------------------');
  console.log('Seed complete.');
  console.log('Org:', org.name, '| slug:', org.slug);
  console.log('Login  admin@himalayaglobal.example / demo1234');
  console.log('---------------------------------------------');
  await pool.end();
}

main().catch(async (e) => { console.error(e); await pool.end(); process.exit(1); });
