import { useEffect, useState } from 'react';
import { Plus, Phone, Mail, ArrowRight } from 'lucide-react';
import api from '../lib/api';
import Badge from '../components/Badge';
import Modal from '../components/Modal';

const SOURCES = ['FACEBOOK_ADS', 'INSTAGRAM', 'WEBSITE_FORM', 'WALK_IN', 'REFERRAL', 'SUB_AGENT', 'OTHER'];
const STATUSES = ['NEW', 'CONTACTED', 'QUALIFIED', 'APPLICATION_STARTED', 'CONVERTED', 'LOST'];
const COUNTRIES = ['Australia', 'UK', 'USA', 'Japan', 'Canada', 'Europe', 'Other'];

export default function Leads() {
  const [leads, setLeads] = useState([]);
  const [filters, setFilters] = useState({ status: '', destinationCountry: '', source: '' });
  const [createOpen, setCreateOpen] = useState(false);
  const [detailLead, setDetailLead] = useState(null);
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    const params = Object.fromEntries(Object.entries(filters).filter(([, v]) => v));
    const { data } = await api.get('/leads', { params });
    setLeads(data);
    setLoading(false);
  }

  useEffect(() => { load(); }, [filters]);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold">Leads & Enquiries</h1>
          <p className="text-sm text-muted">Facebook, Instagram, website, and walk-in enquiries — all in one place.</p>
        </div>
        <button onClick={() => setCreateOpen(true)}
          className="flex items-center gap-2 bg-navy text-white px-4 py-2.5 rounded-lg text-sm font-semibold hover:bg-navy-light">
          <Plus size={16} /> New Lead
        </button>
      </div>

      <div className="flex flex-wrap gap-3">
        <Select label="Status" value={filters.status} onChange={(v) => setFilters((f) => ({ ...f, status: v }))} options={STATUSES} />
        <Select label="Destination" value={filters.destinationCountry} onChange={(v) => setFilters((f) => ({ ...f, destinationCountry: v }))} options={COUNTRIES} />
        <Select label="Source" value={filters.source} onChange={(v) => setFilters((f) => ({ ...f, source: v }))} options={SOURCES} />
      </div>

      <div className="bg-card border border-border rounded-xl overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-navy-soft text-left">
            <tr>
              {['Name', 'Contact', 'Destination', 'Course', 'Source', 'Status', ''].map((h) => (
                <th key={h} className="px-4 py-3 font-semibold text-xs uppercase tracking-wide text-navy">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {leads.map((l) => (
              <tr key={l.id} className="hover:bg-navy-soft/50 cursor-pointer" onClick={() => setDetailLead(l)}>
                <td className="px-4 py-3 font-medium">{l.name}</td>
                <td className="px-4 py-3 text-muted">{l.phone}</td>
                <td className="px-4 py-3">{l.destinationCountry}</td>
                <td className="px-4 py-3">{l.courseInterest}</td>
                <td className="px-4 py-3"><Badge value={l.source} /></td>
                <td className="px-4 py-3"><Badge value={l.status} /></td>
                <td className="px-4 py-3 text-right"><ArrowRight size={16} className="text-muted" /></td>
              </tr>
            ))}
            {!loading && !leads.length && (
              <tr><td colSpan={7} className="px-4 py-8 text-center text-muted">No leads match these filters yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <CreateLeadModal open={createOpen} onClose={() => setCreateOpen(false)} onCreated={() => { setCreateOpen(false); load(); }} />
      <LeadDetailModal lead={detailLead} onClose={() => setDetailLead(null)} onChanged={load} />
    </div>
  );
}

function Select({ label, value, onChange, options }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)}
      className="border border-border rounded-lg px-3 py-2 text-sm bg-card focus:outline-none focus:ring-2 focus:ring-gold">
      <option value="">{label}: All</option>
      {options.map((o) => <option key={o} value={o}>{o.replace(/_/g, ' ')}</option>)}
    </select>
  );
}

function CreateLeadModal({ open, onClose, onCreated }) {
  const [form, setForm] = useState({ name: '', phone: '', email: '', source: 'WALK_IN', destinationCountry: 'Australia', courseInterest: '', notes: '' });
  const [saving, setSaving] = useState(false);
  function update(k, v) { setForm((f) => ({ ...f, [k]: v })); }

  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/leads', form);
      setForm({ name: '', phone: '', email: '', source: 'WALK_IN', destinationCountry: 'Australia', courseInterest: '', notes: '' });
      onCreated();
    } finally { setSaving(false); }
  }

  return (
    <Modal open={open} onClose={onClose} title="Capture new enquiry">
      <form onSubmit={submit} className="space-y-3">
        <Input label="Full name" value={form.name} onChange={(v) => update('name', v)} required />
        <Input label="Phone" value={form.phone} onChange={(v) => update('phone', v)} required />
        <Input label="Email (optional)" value={form.email} onChange={(v) => update('email', v)} />
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-muted mb-1">Source</label>
            <select value={form.source} onChange={(e) => update('source', e.target.value)} className="w-full border border-border rounded-lg px-3 py-2 text-sm">
              {SOURCES.map((s) => <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-muted mb-1">Destination</label>
            <select value={form.destinationCountry} onChange={(e) => update('destinationCountry', e.target.value)} className="w-full border border-border rounded-lg px-3 py-2 text-sm">
              {COUNTRIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
        </div>
        <Input label="Course of interest" value={form.courseInterest} onChange={(v) => update('courseInterest', v)} required placeholder="Nursing, IT, Business..." />
        <div>
          <label className="block text-xs font-semibold text-muted mb-1">Notes</label>
          <textarea value={form.notes} onChange={(e) => update('notes', e.target.value)} rows={2}
            className="w-full border border-border rounded-lg px-3 py-2 text-sm" />
        </div>
        <button disabled={saving} type="submit" className="w-full bg-navy text-white rounded-lg py-2.5 text-sm font-semibold hover:bg-navy-light disabled:opacity-60">
          {saving ? 'Saving…' : 'Save enquiry'}
        </button>
      </form>
    </Modal>
  );
}

function Input({ label, value, onChange, required, placeholder }) {
  return (
    <div>
      <label className="block text-xs font-semibold text-muted mb-1">{label}</label>
      <input value={value} onChange={(e) => onChange(e.target.value)} required={required} placeholder={placeholder}
        className="w-full border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-gold" />
    </div>
  );
}

function LeadDetailModal({ lead, onClose, onChanged }) {
  const [detail, setDetail] = useState(null);
  const [followForm, setFollowForm] = useState({ channel: 'CALL', scheduledAt: '', notes: '' });

  useEffect(() => {
    if (lead) api.get(`/leads/${lead.id}`).then((r) => setDetail(r.data));
    else setDetail(null);
  }, [lead]);

  if (!lead) return null;

  async function updateStatus(status) {
    await api.patch(`/leads/${lead.id}`, { status });
    const { data } = await api.get(`/leads/${lead.id}`);
    setDetail(data);
    onChanged();
  }

  async function convert() {
    await api.post(`/leads/${lead.id}/convert`);
    const { data } = await api.get(`/leads/${lead.id}`);
    setDetail(data);
    onChanged();
  }

  async function addFollowUp(e) {
    e.preventDefault();
    if (!followForm.scheduledAt) return;
    await api.post(`/leads/${lead.id}/follow-ups`, followForm);
    const { data } = await api.get(`/leads/${lead.id}`);
    setDetail(data);
    setFollowForm({ channel: 'CALL', scheduledAt: '', notes: '' });
  }

  async function markDone(id) {
    await api.patch(`/leads/follow-ups/${id}`, { status: 'DONE' });
    const { data } = await api.get(`/leads/${lead.id}`);
    setDetail(data);
  }

  return (
    <Modal open={!!lead} onClose={onClose} title={lead.name} wide>
      {!detail ? <p className="text-sm text-muted">Loading…</p> : (
        <div className="space-y-5">
          <div className="flex flex-wrap gap-4 text-sm">
            <span className="flex items-center gap-1.5 text-muted"><Phone size={14} /> {detail.phone}</span>
            {detail.email && <span className="flex items-center gap-1.5 text-muted"><Mail size={14} /> {detail.email}</span>}
            <Badge value={detail.source} />
            <Badge value={detail.status} />
          </div>

          <div className="flex flex-wrap gap-2">
            {STATUSES.map((s) => (
              <button key={s} onClick={() => updateStatus(s)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${detail.status === s ? 'bg-navy text-white border-navy' : 'border-border hover:bg-navy-soft'}`}>
                {s.replace(/_/g, ' ')}
              </button>
            ))}
          </div>

          {detail.status !== 'CONVERTED' && (
            <button onClick={convert} className="bg-gold text-ink px-4 py-2 rounded-lg text-sm font-bold hover:brightness-95">
              Convert to Student →
            </button>
          )}

          <div>
            <h4 className="font-display font-bold text-sm mb-2">Follow-ups</h4>
            <div className="space-y-2 mb-3">
              {detail.followUps?.map((f) => (
                <div key={f.id} className="flex items-center justify-between bg-navy-soft rounded-lg px-3 py-2 text-sm">
                  <div>
                    <span className="font-medium">{f.channel}</span>
                    <span className="text-muted ml-2">{new Date(f.scheduledAt).toLocaleString()}</span>
                    {f.notes && <div className="text-xs text-muted">{f.notes}</div>}
                  </div>
                  {f.status === 'PENDING' ? (
                    <button onClick={() => markDone(f.id)} className="text-xs font-semibold text-success">Mark done</button>
                  ) : <Badge value={f.status} />}
                </div>
              ))}
              {!detail.followUps?.length && <p className="text-sm text-muted">No follow-ups scheduled.</p>}
            </div>
            <form onSubmit={addFollowUp} className="flex flex-wrap gap-2 items-end">
              <select value={followForm.channel} onChange={(e) => setFollowForm((f) => ({ ...f, channel: e.target.value }))}
                className="border border-border rounded-lg px-2 py-2 text-sm">
                {['CALL', 'SMS', 'WHATSAPP', 'EMAIL', 'IN_PERSON'].map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <input type="datetime-local" value={followForm.scheduledAt} onChange={(e) => setFollowForm((f) => ({ ...f, scheduledAt: e.target.value }))}
                className="border border-border rounded-lg px-2 py-2 text-sm" required />
              <input placeholder="Notes" value={followForm.notes} onChange={(e) => setFollowForm((f) => ({ ...f, notes: e.target.value }))}
                className="border border-border rounded-lg px-2 py-2 text-sm flex-1 min-w-[120px]" />
              <button type="submit" className="bg-navy text-white px-3 py-2 rounded-lg text-sm font-semibold">Schedule</button>
            </form>
          </div>
        </div>
      )}
    </Modal>
  );
}
