import { useEffect, useRef, useState } from 'react';
import { Plus, FileCheck2, FileX2, FileClock, KeyRound, Copy, Check, Upload } from 'lucide-react';
import api from '../lib/api';
import Badge from '../components/Badge';
import Modal from '../components/Modal';

export default function Students() {
  const [students, setStudents] = useState([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [activeId, setActiveId] = useState(null);

  async function load() {
    const { data } = await api.get('/students');
    setStudents(data);
  }
  useEffect(() => { load(); }, []);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold">Students</h1>
          <p className="text-sm text-muted">Converted leads and their document checklists.</p>
        </div>
        <button onClick={() => setCreateOpen(true)} className="flex items-center gap-2 bg-navy text-white px-4 py-2.5 rounded-lg text-sm font-semibold hover:bg-navy-light">
          <Plus size={16} /> Add Student
        </button>
      </div>

      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
        {students.map((s) => (
          <button key={s.id} onClick={() => setActiveId(s.id)} className="text-left bg-card border border-border rounded-xl p-5 hover:border-gold transition-colors">
            <div className="font-display font-bold">{s.name}</div>
            <div className="text-sm text-muted">{s.phone}</div>
            <div className="text-sm mt-1">{s.destinationCountry} · {s.courseInterest}</div>
            <div className="mt-3 flex items-center gap-2">
              <div className="flex-1 h-1.5 rounded-full bg-navy-soft overflow-hidden">
                <div className="h-full bg-gold" style={{ width: `${s.docsTotal ? (s.docsVerified / s.docsTotal) * 100 : 0}%` }} />
              </div>
              <span className="text-xs text-muted">{s.docsVerified}/{s.docsTotal} docs</span>
            </div>
          </button>
        ))}
        {!students.length && <p className="text-sm text-muted">No students yet — convert a qualified lead, or add one directly.</p>}
      </div>

      <CreateStudentModal open={createOpen} onClose={() => setCreateOpen(false)} onCreated={() => { setCreateOpen(false); load(); }} />
      <StudentDetailModal id={activeId} onClose={() => setActiveId(null)} onChanged={load} />
    </div>
  );
}

function CreateStudentModal({ open, onClose, onCreated }) {
  const [form, setForm] = useState({ name: '', phone: '', email: '', destinationCountry: '', courseInterest: '' });
  const [saving, setSaving] = useState(false);
  function update(k, v) { setForm((f) => ({ ...f, [k]: v })); }
  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    try { await api.post('/students', form); onCreated(); } finally { setSaving(false); }
  }
  return (
    <Modal open={open} onClose={onClose} title="Add student directly">
      <form onSubmit={submit} className="space-y-3">
        {['name', 'phone', 'email', 'destinationCountry', 'courseInterest'].map((k) => (
          <div key={k}>
            <label className="block text-xs font-semibold text-muted mb-1 capitalize">{k.replace(/([A-Z])/g, ' $1')}</label>
            <input value={form[k]} onChange={(e) => update(k, e.target.value)} required={k === 'name' || k === 'phone'}
              className="w-full border border-border rounded-lg px-3 py-2 text-sm" />
          </div>
        ))}
        <button disabled={saving} className="w-full bg-navy text-white rounded-lg py-2.5 text-sm font-semibold">{saving ? 'Saving…' : 'Add student'}</button>
      </form>
    </Modal>
  );
}

const DOC_ICON = { VERIFIED: FileCheck2, REJECTED: FileX2, PENDING: FileClock, UPLOADED: FileClock };

function StudentDetailModal({ id, onClose, onChanged }) {
  const [student, setStudent] = useState(null);
  const [tab, setTab] = useState('documents');
  const [portalCreds, setPortalCreds] = useState(null);
  const [copied, setCopied] = useState(false);
  const [granting, setGranting] = useState(false);
  const [uploadingId, setUploadingId] = useState(null);
  const fileInputRef = useRef(null);
  const pendingDocRef = useRef(null);

  async function load() {
    if (!id) return setStudent(null);
    const { data } = await api.get(`/students/${id}`);
    setStudent(data);
  }
  useEffect(() => { load(); setPortalCreds(null); }, [id]);

  if (!id) return null;

  async function setDocStatus(docId, status) {
    let rejectionReason;
    if (status === 'REJECTED') rejectionReason = prompt('Reason for rejecting this document?') || 'Not specified';
    await api.patch(`/students/${id}/documents/${docId}`, { status, rejectionReason });
    load();
    onChanged();
  }

  function triggerUpload(docId) {
    pendingDocRef.current = docId;
    fileInputRef.current?.click();
  }

  async function handleFileChosen(e) {
    const file = e.target.files?.[0];
    const docId = pendingDocRef.current;
    if (!file || !docId) return;
    setUploadingId(docId);
    try {
      const formData = new FormData();
      formData.append('file', file);
      await api.post(`/students/${id}/documents/${docId}/upload`, formData);
      await load();
      onChanged();
    } catch (err) {
      alert(err.response?.data?.error || 'Upload failed');
    } finally {
      setUploadingId(null);
      e.target.value = '';
    }
  }

  async function grantPortalAccess() {
    setGranting(true);
    try {
      const { data } = await api.post(`/students/${id}/portal-access`);
      setPortalCreds(data);
      load();
      onChanged();
    } catch (err) {
      alert(err.response?.data?.error || 'Could not grant portal access');
    } finally { setGranting(false); }
  }

  async function resetPortalPassword() {
    setGranting(true);
    try {
      const { data } = await api.post(`/students/${id}/portal-access/reset`);
      setPortalCreds(data);
    } catch (err) {
      alert(err.response?.data?.error || 'Could not reset password');
    } finally { setGranting(false); }
  }

  function copyCreds() {
    if (!portalCreds) return;
    navigator.clipboard.writeText(`Login: ${portalCreds.loginIdentifier}\nPassword: ${portalCreds.temporaryPassword}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <Modal open={!!id} onClose={onClose} title={student?.name || ''} wide>
      {!student ? <p className="text-sm text-muted">Loading…</p> : (
        <div>
          <div className="flex gap-2 mb-4 border-b border-border">
            {['documents', 'applications', 'payments', 'portal access'].map((t) => (
              <button key={t} onClick={() => setTab(t)}
                className={`px-3 py-2 text-sm font-semibold capitalize border-b-2 -mb-px ${tab === t ? 'border-gold text-ink' : 'border-transparent text-muted'}`}>
                {t}
              </button>
            ))}
          </div>

          {tab === 'documents' && (
            <div className="space-y-2">
              <input ref={fileInputRef} type="file" className="hidden" onChange={handleFileChosen} accept=".pdf,.jpg,.jpeg,.png" />
              {student.documents.map((d) => {
                const Icon = DOC_ICON[d.status] || FileClock;
                return (
                  <div key={d.id} className="flex items-center justify-between bg-navy-soft rounded-lg px-3 py-2.5">
                    <div className="flex items-center gap-2 text-sm">
                      <Icon size={16} className="text-muted" />
                      <span className="font-medium">{d.label}</span>
                      {d.rejectionReason && d.status === 'REJECTED' && <span className="text-xs text-danger">— {d.rejectionReason}</span>}
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge value={d.status} />
                      {d.status === 'UPLOADED' && (
                        <>
                          <button onClick={() => setDocStatus(d.id, 'VERIFIED')} className="text-xs font-semibold text-success">Verify</button>
                          <button onClick={() => setDocStatus(d.id, 'REJECTED')} className="text-xs font-semibold text-danger">Reject</button>
                        </>
                      )}
                      {d.status !== 'VERIFIED' && d.status !== 'UPLOADED' && (
                        <button onClick={() => triggerUpload(d.id)} disabled={uploadingId === d.id}
                          className="flex items-center gap-1.5 bg-navy text-white px-2.5 py-1.5 rounded-lg text-xs font-semibold disabled:opacity-60">
                          <Upload size={12} /> {uploadingId === d.id ? 'Uploading…' : 'Upload for them'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
              {!student.documents.length && <p className="text-sm text-muted">No document checklist for this student yet.</p>}
            </div>
          )}

          {tab === 'applications' && (
            <div className="space-y-2">
              {student.applications.map((a) => (
                <div key={a.id} className="bg-navy-soft rounded-lg px-3 py-2.5 flex items-center justify-between text-sm">
                  <div>
                    <span className="font-medium">{a.institutionName}</span>
                    <span className="text-muted"> — {a.courseName} ({a.intake})</span>
                  </div>
                  <Badge value={a.stage} />
                </div>
              ))}
              {!student.applications.length && <p className="text-sm text-muted">No applications yet — create one from the Application Pipeline page.</p>}
            </div>
          )}

          {tab === 'payments' && (
            <div className="space-y-2">
              {student.payments.map((p) => (
                <div key={p.id} className="bg-navy-soft rounded-lg px-3 py-2.5 flex items-center justify-between text-sm">
                  <div>
                    <span className="font-medium">{p.type.replace(/_/g, ' ')}</span>
                    <span className="text-muted"> · {p.method.replace(/_/g, ' ')} · {p.receiptNumber}</span>
                  </div>
                  <span className="font-bold">NPR {Number(p.amountNpr).toLocaleString('en-IN')}</span>
                </div>
              ))}
              {!student.payments.length && <p className="text-sm text-muted">No payments recorded yet — add one from Billing & Invoices.</p>}
            </div>
          )}

          {tab === 'portal access' && (
            <div className="space-y-4">
              {student.userId && !portalCreds ? (
                <div className="space-y-3">
                  <div className="flex items-center gap-2 bg-success-soft text-success rounded-lg px-4 py-3 text-sm font-semibold">
                    <KeyRound size={16} /> This student already has portal access.
                  </div>
                  <button disabled={granting} onClick={resetPortalPassword} className="text-sm font-semibold text-ink underline disabled:opacity-60">
                    {granting ? 'Resetting…' : 'Reset their password'}
                  </button>
                </div>
              ) : portalCreds ? (
                <div className="bg-gold-soft rounded-lg p-4 space-y-2">
                  <p className="text-sm font-semibold">Share these with the student (shown once):</p>
                  <div className="bg-card rounded-lg p-3 font-mono text-sm space-y-1">
                    <div>Login: <b>{portalCreds.loginIdentifier}</b> (phone number)</div>
                    <div>Password: <b>{portalCreds.temporaryPassword}</b></div>
                  </div>
                  <button onClick={copyCreds} className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                    {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? 'Copied' : 'Copy to clipboard'}
                  </button>
                  <p className="text-xs text-muted">The student can log in at your portal URL with this phone number and password, then view their documents, applications, payments, and classes.</p>
                </div>
              ) : (
                <div>
                  <p className="text-sm text-muted mb-3">Give this student their own login so they can upload documents and track their progress themselves.</p>
                  <button disabled={granting} onClick={grantPortalAccess} className="flex items-center gap-2 bg-navy text-white px-4 py-2.5 rounded-lg text-sm font-semibold hover:bg-navy-light disabled:opacity-60">
                    <KeyRound size={16} /> {granting ? 'Creating…' : 'Grant portal access'}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
