import { useEffect, useState } from 'react';
import { Plus, QrCode } from 'lucide-react';
import api from '../lib/api';
import Modal from '../components/Modal';
import Badge from '../components/Badge';

export default function TestPrep() {
  const [tab, setTab] = useState('batches');
  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-extrabold">Test Prep & Batches</h1>
        <p className="text-sm text-muted">IELTS, PTE, TOEFL, and Japanese language classes.</p>
      </div>
      <div className="flex gap-2 border-b border-border">
        {['batches', 'mock tests'].map((t) => (
          <button key={t} onClick={() => setTab(t)}
            className={`px-3 py-2 text-sm font-semibold capitalize border-b-2 -mb-px ${tab === t ? 'border-gold text-ink' : 'border-transparent text-muted'}`}>
            {t}
          </button>
        ))}
      </div>
      {tab === 'batches' ? <BatchesTab /> : <MockTestsTab />}
    </div>
  );
}

function BatchesTab() {
  const [batches, setBatches] = useState([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [activeBatch, setActiveBatch] = useState(null);

  async function load() { const { data } = await api.get('/batches'); setBatches(data); }
  useEffect(() => { load(); }, []);

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <button onClick={() => setCreateOpen(true)} className="flex items-center gap-2 bg-navy text-white px-4 py-2.5 rounded-lg text-sm font-semibold hover:bg-navy-light">
          <Plus size={16} /> New Batch
        </button>
      </div>
      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
        {batches.map((b) => (
          <button key={b.id} onClick={() => setActiveBatch(b)} className="text-left bg-card border border-border rounded-xl p-5 hover:border-gold transition-colors">
            <div className="flex items-center justify-between mb-1">
              <span className="font-display font-bold">{b.name}</span>
              <Badge value={b.examType} />
            </div>
            <div className="text-sm text-muted">{b.shift} shift · {b.roomName}</div>
            <div className="text-sm text-muted">Trainer: {b.trainerName}</div>
            <div className="text-xs text-muted mt-2">{b.enrolledCount}/{b.capacity} enrolled</div>
          </button>
        ))}
        {!batches.length && <p className="text-sm text-muted">No batches scheduled yet.</p>}
      </div>
      <CreateBatchModal open={createOpen} onClose={() => setCreateOpen(false)} onCreated={() => { setCreateOpen(false); load(); }} />
      <BatchDetailModal batch={activeBatch} onClose={() => setActiveBatch(null)} onChanged={load} />
    </div>
  );
}

function CreateBatchModal({ open, onClose, onCreated }) {
  const [form, setForm] = useState({ name: '', examType: 'IELTS', shift: 'MORNING', trainerName: '', roomName: '', startDate: '', capacity: 20 });
  const [saving, setSaving] = useState(false);
  function update(k, v) { setForm((f) => ({ ...f, [k]: v })); }
  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    try { await api.post('/batches', form); onCreated(); } finally { setSaving(false); }
  }
  return (
    <Modal open={open} onClose={onClose} title="Schedule a new batch">
      <form onSubmit={submit} className="space-y-3">
        <div>
          <label className="block text-xs font-semibold text-muted mb-1">Batch name</label>
          <input required value={form.name} onChange={(e) => update('name', e.target.value)} placeholder="IELTS Evening Batch B" className="w-full border border-border rounded-lg px-3 py-2 text-sm" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-muted mb-1">Exam type</label>
            <select value={form.examType} onChange={(e) => update('examType', e.target.value)} className="w-full border border-border rounded-lg px-3 py-2 text-sm">
              {['IELTS', 'PTE', 'TOEFL', 'JLPT', 'OTHER'].map((x) => <option key={x} value={x}>{x}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-muted mb-1">Shift</label>
            <select value={form.shift} onChange={(e) => update('shift', e.target.value)} className="w-full border border-border rounded-lg px-3 py-2 text-sm">
              {['MORNING', 'DAY', 'EVENING'].map((x) => <option key={x} value={x}>{x}</option>)}
            </select>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-muted mb-1">Trainer</label>
            <input required value={form.trainerName} onChange={(e) => update('trainerName', e.target.value)} className="w-full border border-border rounded-lg px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-muted mb-1">Room</label>
            <input required value={form.roomName} onChange={(e) => update('roomName', e.target.value)} className="w-full border border-border rounded-lg px-3 py-2 text-sm" />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-muted mb-1">Start date</label>
            <input required type="date" value={form.startDate} onChange={(e) => update('startDate', e.target.value)} className="w-full border border-border rounded-lg px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-muted mb-1">Capacity</label>
            <input type="number" value={form.capacity} onChange={(e) => update('capacity', e.target.value)} className="w-full border border-border rounded-lg px-3 py-2 text-sm" />
          </div>
        </div>
        <button disabled={saving} className="w-full bg-navy text-white rounded-lg py-2.5 text-sm font-semibold">{saving ? 'Saving…' : 'Create batch'}</button>
      </form>
    </Modal>
  );
}

function BatchDetailModal({ batch, onClose, onChanged }) {
  const [roster, setRoster] = useState([]);
  const [students, setStudents] = useState([]);
  const [addStudentId, setAddStudentId] = useState('');
  const [code, setCode] = useState(null);
  const [attendance, setAttendance] = useState([]);
  const today = new Date().toISOString().slice(0, 10);

  async function load() {
    if (!batch) return;
    const [r, s, a, c] = await Promise.all([
      api.get(`/batches/${batch.id}/roster`),
      api.get('/students'),
      api.get(`/batches/${batch.id}/attendance`, { params: { date: today } }),
      api.get(`/batches/${batch.id}/attendance/today-code`),
    ]);
    setRoster(r.data); setStudents(s.data); setAttendance(a.data); setCode(c.data.code);
  }
  useEffect(() => { load(); }, [batch]);

  if (!batch) return null;

  async function enroll() {
    if (!addStudentId) return;
    await api.post(`/batches/${batch.id}/enroll`, { studentId: addStudentId });
    setAddStudentId('');
    load();
    onChanged();
  }

  async function mark(studentId, status) {
    await api.post(`/batches/${batch.id}/attendance/mark`, { studentId, date: today, status });
    load();
  }

  function attendanceFor(studentId) {
    return attendance.find((a) => a.studentId === studentId)?.status;
  }

  return (
    <Modal open={!!batch} onClose={onClose} title={batch.name} wide>
      <div className="space-y-5">
        <div className="flex items-center gap-2 bg-gold-soft rounded-lg px-4 py-3">
          <QrCode size={20} />
          <div>
            <div className="text-xs font-semibold text-muted">Today's check-in code (display on classroom screen)</div>
            <div className="font-mono font-bold text-lg tracking-widest">{code}</div>
          </div>
        </div>

        <div>
          <h4 className="font-display font-bold text-sm mb-2">Roster & Attendance — {today}</h4>
          <div className="space-y-1.5">
            {roster.map((s) => (
              <div key={s.id} className="flex items-center justify-between bg-navy-soft rounded-lg px-3 py-2 text-sm">
                <span className="font-medium">{s.name}</span>
                <div className="flex gap-1.5">
                  {['PRESENT', 'LATE', 'ABSENT'].map((st) => (
                    <button key={st} onClick={() => mark(s.id, st)}
                      className={`px-2 py-1 rounded text-xs font-semibold ${attendanceFor(s.id) === st ? 'bg-navy text-white' : 'bg-card border border-border text-muted'}`}>
                      {st}
                    </button>
                  ))}
                </div>
              </div>
            ))}
            {!roster.length && <p className="text-sm text-muted">No students enrolled yet.</p>}
          </div>
        </div>

        <div className="flex gap-2">
          <select value={addStudentId} onChange={(e) => setAddStudentId(e.target.value)} className="flex-1 border border-border rounded-lg px-3 py-2 text-sm">
            <option value="">Enroll a student…</option>
            {students.filter((s) => !roster.find((r) => r.id === s.id)).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <button onClick={enroll} className="bg-navy text-white px-4 py-2 rounded-lg text-sm font-semibold">Enroll</button>
        </div>
      </div>
    </Modal>
  );
}

function MockTestsTab() {
  const [tests, setTests] = useState([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [active, setActive] = useState(null);

  async function load() { const { data } = await api.get('/batches/mock-tests/list'); setTests(data); }
  useEffect(() => { load(); }, []);

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <button onClick={() => setCreateOpen(true)} className="flex items-center gap-2 bg-navy text-white px-4 py-2.5 rounded-lg text-sm font-semibold hover:bg-navy-light">
          <Plus size={16} /> New Mock Test
        </button>
      </div>
      <div className="bg-card border border-border rounded-xl overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-navy-soft text-left">
            <tr>{['Title', 'Exam', 'Date', ''].map((h) => <th key={h} className="px-4 py-3 font-semibold text-xs uppercase text-navy">{h}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-border">
            {tests.map((t) => (
              <tr key={t.id} className="hover:bg-navy-soft/50 cursor-pointer" onClick={() => setActive(t)}>
                <td className="px-4 py-3 font-medium">{t.title}</td>
                <td className="px-4 py-3"><Badge value={t.examType} /></td>
                <td className="px-4 py-3 text-muted">{new Date(t.testDate).toLocaleDateString()}</td>
                <td className="px-4 py-3 text-right text-xs text-gold font-semibold">View results →</td>
              </tr>
            ))}
            {!tests.length && <tr><td colSpan={4} className="px-4 py-8 text-center text-muted">No mock tests yet.</td></tr>}
          </tbody>
        </table>
      </div>
      <CreateMockTestModal open={createOpen} onClose={() => setCreateOpen(false)} onCreated={() => { setCreateOpen(false); load(); }} />
      <MockTestResultsModal test={active} onClose={() => setActive(null)} />
    </div>
  );
}

function CreateMockTestModal({ open, onClose, onCreated }) {
  const [form, setForm] = useState({ title: '', examType: 'IELTS', testDate: '' });
  const [saving, setSaving] = useState(false);
  async function submit(e) {
    e.preventDefault(); setSaving(true);
    try { await api.post('/batches/mock-tests', form); onCreated(); } finally { setSaving(false); }
  }
  return (
    <Modal open={open} onClose={onClose} title="Schedule mock test">
      <form onSubmit={submit} className="space-y-3">
        <div>
          <label className="block text-xs font-semibold text-muted mb-1">Title</label>
          <input required value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} className="w-full border border-border rounded-lg px-3 py-2 text-sm" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-muted mb-1">Exam type</label>
            <select value={form.examType} onChange={(e) => setForm((f) => ({ ...f, examType: e.target.value }))} className="w-full border border-border rounded-lg px-3 py-2 text-sm">
              {['IELTS', 'PTE', 'TOEFL', 'JLPT', 'OTHER'].map((x) => <option key={x} value={x}>{x}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-muted mb-1">Test date</label>
            <input required type="date" value={form.testDate} onChange={(e) => setForm((f) => ({ ...f, testDate: e.target.value }))} className="w-full border border-border rounded-lg px-3 py-2 text-sm" />
          </div>
        </div>
        <button disabled={saving} className="w-full bg-navy text-white rounded-lg py-2.5 text-sm font-semibold">{saving ? 'Saving…' : 'Schedule'}</button>
      </form>
    </Modal>
  );
}

function MockTestResultsModal({ test, onClose }) {
  const [results, setResults] = useState([]);
  const [students, setStudents] = useState([]);
  const [form, setForm] = useState({ studentId: '', overallScore: '', listening: '', reading: '', writing: '', speaking: '' });

  async function load() {
    if (!test) return;
    const [r, s] = await Promise.all([api.get(`/batches/mock-tests/${test.id}/results`), api.get('/students')]);
    setResults(r.data); setStudents(s.data);
  }
  useEffect(() => { load(); }, [test]);

  if (!test) return null;

  async function submitResult(e) {
    e.preventDefault();
    await api.post(`/batches/mock-tests/${test.id}/results`, {
      studentId: form.studentId,
      overallScore: Number(form.overallScore),
      readyForExam: Number(form.overallScore) >= 6.5,
      scoreBreakdown: { listening: Number(form.listening) || null, reading: Number(form.reading) || null, writing: Number(form.writing) || null, speaking: Number(form.speaking) || null },
    });
    setForm({ studentId: '', overallScore: '', listening: '', reading: '', writing: '', speaking: '' });
    load();
  }

  return (
    <Modal open={!!test} onClose={onClose} title={test.title} wide>
      <div className="space-y-5">
        <div className="space-y-1.5">
          {results.map((r) => (
            <div key={r.id} className="flex items-center justify-between bg-navy-soft rounded-lg px-3 py-2 text-sm">
              <span className="font-medium">{r.studentName}</span>
              <div className="flex items-center gap-3">
                <span className="text-muted">L{r.scoreBreakdown?.listening ?? '-'} R{r.scoreBreakdown?.reading ?? '-'} W{r.scoreBreakdown?.writing ?? '-'} S{r.scoreBreakdown?.speaking ?? '-'}</span>
                <span className="font-bold">{r.overallScore}</span>
                {r.readyForExam ? <Badge value="VERIFIED" className="!bg-success-soft !text-success" /> : <Badge value="PENDING" />}
              </div>
            </div>
          ))}
          {!results.length && <p className="text-sm text-muted">No results graded yet.</p>}
        </div>
        <form onSubmit={submitResult} className="grid grid-cols-3 gap-2 items-end bg-card border border-border rounded-lg p-3">
          <select required value={form.studentId} onChange={(e) => setForm((f) => ({ ...f, studentId: e.target.value }))} className="col-span-3 border border-border rounded px-2 py-1.5 text-sm">
            <option value="">Student…</option>
            {students.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          {['listening', 'reading', 'writing', 'speaking'].map((k) => (
            <input key={k} placeholder={k} type="number" step="0.5" value={form[k]} onChange={(e) => setForm((f) => ({ ...f, [k]: e.target.value }))} className="border border-border rounded px-2 py-1.5 text-sm" />
          ))}
          <input required placeholder="Overall" type="number" step="0.5" value={form.overallScore} onChange={(e) => setForm((f) => ({ ...f, overallScore: e.target.value }))} className="border border-border rounded px-2 py-1.5 text-sm" />
          <button className="col-span-3 bg-navy text-white rounded-lg py-2 text-sm font-semibold mt-1">Save result</button>
        </form>
      </div>
    </Modal>
  );
}
