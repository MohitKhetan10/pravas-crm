import { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import api from '../lib/api';
import Badge from '../components/Badge';
import Modal from '../components/Modal';

const REGIONS = ['KATHMANDU', 'POKHARA', 'CHITWAN', 'ITAHARI', 'BIRATNAGAR', 'BUTWAL', 'OTHER'];

export default function Partners() {
  const [tab, setTab] = useState('institutions');
  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-extrabold">Partners & Agents</h1>
        <p className="text-sm text-muted">Partner universities and your regional sub-agent network.</p>
      </div>
      <div className="flex gap-2 border-b border-border">
        {['institutions', 'sub-agents', 'commissions'].map((t) => (
          <button key={t} onClick={() => setTab(t)}
            className={`px-3 py-2 text-sm font-semibold capitalize border-b-2 -mb-px ${tab === t ? 'border-gold text-ink' : 'border-transparent text-muted'}`}>
            {t}
          </button>
        ))}
      </div>
      {tab === 'institutions' && <InstitutionsTab />}
      {tab === 'sub-agents' && <SubAgentsTab />}
      {tab === 'commissions' && <CommissionsTab />}
    </div>
  );
}

function InstitutionsTab() {
  const [items, setItems] = useState([]);
  const [createOpen, setCreateOpen] = useState(false);
  async function load() { const { data } = await api.get('/prm/institutions'); setItems(data); }
  useEffect(() => { load(); }, []);

  return (
    <div className="space-y-4">
      <div className="flex justify-end"><button onClick={() => setCreateOpen(true)} className="flex items-center gap-2 bg-navy text-white px-4 py-2.5 rounded-lg text-sm font-semibold"><Plus size={16} /> Add Institution</button></div>
      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
        {items.map((i) => (
          <div key={i.id} className="bg-card border border-border rounded-xl p-5">
            <div className="font-display font-bold">{i.name}</div>
            <div className="text-sm text-muted">{i.country}</div>
            {i.commissionPercent && <div className="text-sm mt-1">Commission: {i.commissionPercent}%</div>}
            {i.contactName && <div className="text-xs text-muted mt-2">{i.contactName} · {i.contactEmail}</div>}
          </div>
        ))}
        {!items.length && <p className="text-sm text-muted">No partner institutions yet.</p>}
      </div>
      <CreateInstitutionModal open={createOpen} onClose={() => setCreateOpen(false)} onCreated={() => { setCreateOpen(false); load(); }} />
    </div>
  );
}

function CreateInstitutionModal({ open, onClose, onCreated }) {
  const [form, setForm] = useState({ name: '', country: '', commissionPercent: '', contactName: '', contactEmail: '', contactPhone: '' });
  const [saving, setSaving] = useState(false);
  function update(k, v) { setForm((f) => ({ ...f, [k]: v })); }
  async function submit(e) {
    e.preventDefault(); setSaving(true);
    try { await api.post('/prm/institutions', { ...form, commissionPercent: form.commissionPercent ? Number(form.commissionPercent) : undefined }); onCreated(); } finally { setSaving(false); }
  }
  return (
    <Modal open={open} onClose={onClose} title="Add partner institution">
      <form onSubmit={submit} className="space-y-3">
        <div><label className="block text-xs font-semibold text-muted mb-1">Name</label><input required value={form.name} onChange={(e) => update('name', e.target.value)} className="w-full border border-border rounded-lg px-3 py-2 text-sm" /></div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="block text-xs font-semibold text-muted mb-1">Country</label><input required value={form.country} onChange={(e) => update('country', e.target.value)} className="w-full border border-border rounded-lg px-3 py-2 text-sm" /></div>
          <div><label className="block text-xs font-semibold text-muted mb-1">Commission %</label><input type="number" value={form.commissionPercent} onChange={(e) => update('commissionPercent', e.target.value)} className="w-full border border-border rounded-lg px-3 py-2 text-sm" /></div>
        </div>
        <div><label className="block text-xs font-semibold text-muted mb-1">Contact name</label><input value={form.contactName} onChange={(e) => update('contactName', e.target.value)} className="w-full border border-border rounded-lg px-3 py-2 text-sm" /></div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="block text-xs font-semibold text-muted mb-1">Contact email</label><input value={form.contactEmail} onChange={(e) => update('contactEmail', e.target.value)} className="w-full border border-border rounded-lg px-3 py-2 text-sm" /></div>
          <div><label className="block text-xs font-semibold text-muted mb-1">Contact phone</label><input value={form.contactPhone} onChange={(e) => update('contactPhone', e.target.value)} className="w-full border border-border rounded-lg px-3 py-2 text-sm" /></div>
        </div>
        <button disabled={saving} className="w-full bg-navy text-white rounded-lg py-2.5 text-sm font-semibold">{saving ? 'Saving…' : 'Add institution'}</button>
      </form>
    </Modal>
  );
}

function SubAgentsTab() {
  const [items, setItems] = useState([]);
  const [createOpen, setCreateOpen] = useState(false);
  async function load() { const { data } = await api.get('/prm/sub-agents'); setItems(data); }
  useEffect(() => { load(); }, []);

  return (
    <div className="space-y-4">
      <div className="flex justify-end"><button onClick={() => setCreateOpen(true)} className="flex items-center gap-2 bg-navy text-white px-4 py-2.5 rounded-lg text-sm font-semibold"><Plus size={16} /> Add Sub-Agent</button></div>
      <div className="bg-card border border-border rounded-xl overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-navy-soft text-left"><tr>{['Name', 'Region', 'Phone', 'Rate', 'Students', 'Paid (NPR)', 'Pending (NPR)'].map((h) => <th key={h} className="px-4 py-3 font-semibold text-xs uppercase text-navy">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-border">
            {items.map((s) => (
              <tr key={s.id}>
                <td className="px-4 py-3 font-medium">{s.name}</td>
                <td className="px-4 py-3"><Badge value={s.region} /></td>
                <td className="px-4 py-3 text-muted">{s.phone}</td>
                <td className="px-4 py-3">{s.commissionRate}%</td>
                <td className="px-4 py-3">{s.studentsSubmitted}</td>
                <td className="px-4 py-3 text-success font-semibold">{Number(s.totalPaidNpr).toLocaleString('en-IN')}</td>
                <td className="px-4 py-3 text-gold font-semibold">{Number(s.totalPendingNpr).toLocaleString('en-IN')}</td>
              </tr>
            ))}
            {!items.length && <tr><td colSpan={7} className="px-4 py-8 text-center text-muted">No sub-agents yet.</td></tr>}
          </tbody>
        </table>
      </div>
      <CreateSubAgentModal open={createOpen} onClose={() => setCreateOpen(false)} onCreated={() => { setCreateOpen(false); load(); }} />
    </div>
  );
}

function CreateSubAgentModal({ open, onClose, onCreated }) {
  const [form, setForm] = useState({ name: '', region: 'POKHARA', phone: '', email: '', commissionRate: 20 });
  const [saving, setSaving] = useState(false);
  function update(k, v) { setForm((f) => ({ ...f, [k]: v })); }
  async function submit(e) {
    e.preventDefault(); setSaving(true);
    try { await api.post('/prm/sub-agents', { ...form, commissionRate: Number(form.commissionRate) }); onCreated(); } finally { setSaving(false); }
  }
  return (
    <Modal open={open} onClose={onClose} title="Add regional sub-agent">
      <form onSubmit={submit} className="space-y-3">
        <div><label className="block text-xs font-semibold text-muted mb-1">Agency name</label><input required value={form.name} onChange={(e) => update('name', e.target.value)} className="w-full border border-border rounded-lg px-3 py-2 text-sm" /></div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="block text-xs font-semibold text-muted mb-1">Region</label><select value={form.region} onChange={(e) => update('region', e.target.value)} className="w-full border border-border rounded-lg px-3 py-2 text-sm">{REGIONS.map((r) => <option key={r} value={r}>{r}</option>)}</select></div>
          <div><label className="block text-xs font-semibold text-muted mb-1">Commission rate %</label><input type="number" value={form.commissionRate} onChange={(e) => update('commissionRate', e.target.value)} className="w-full border border-border rounded-lg px-3 py-2 text-sm" /></div>
        </div>
        <div><label className="block text-xs font-semibold text-muted mb-1">Phone</label><input required value={form.phone} onChange={(e) => update('phone', e.target.value)} className="w-full border border-border rounded-lg px-3 py-2 text-sm" /></div>
        <button disabled={saving} className="w-full bg-navy text-white rounded-lg py-2.5 text-sm font-semibold">{saving ? 'Saving…' : 'Add sub-agent'}</button>
      </form>
    </Modal>
  );
}

function CommissionsTab() {
  const [items, setItems] = useState([]);
  async function load() { const { data } = await api.get('/prm/commissions'); setItems(data); }
  useEffect(() => { load(); }, []);

  async function setStatus(id, status) {
    await api.patch(`/prm/commissions/${id}`, { status });
    load();
  }

  return (
    <div className="bg-card border border-border rounded-xl overflow-hidden">
      <table className="w-full text-sm">
        <thead className="bg-navy-soft text-left"><tr>{['Student', 'Institution', 'Sub-agent', 'Amount (NPR)', 'Status', ''].map((h) => <th key={h} className="px-4 py-3 font-semibold text-xs uppercase text-navy">{h}</th>)}</tr></thead>
        <tbody className="divide-y divide-border">
          {items.map((c) => (
            <tr key={c.id}>
              <td className="px-4 py-3 font-medium">{c.studentName}</td>
              <td className="px-4 py-3">{c.institutionName}</td>
              <td className="px-4 py-3 text-muted">{c.subAgentName || '—'}</td>
              <td className="px-4 py-3 font-semibold">{Number(c.amountNpr).toLocaleString('en-IN')}</td>
              <td className="px-4 py-3"><Badge value={c.status} /></td>
              <td className="px-4 py-3 text-right">
                {c.status !== 'PAID' && (
                  <select onChange={(e) => setStatus(c.id, e.target.value)} value="" className="text-xs border border-border rounded px-2 py-1">
                    <option value="" disabled>Update…</option>
                    {['APPROVED', 'PAID'].filter((s) => s !== c.status).map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                )}
              </td>
            </tr>
          ))}
          {!items.length && <tr><td colSpan={6} className="px-4 py-8 text-center text-muted">No commission payouts yet — these are created once a student enrolls via a sub-agent referral.</td></tr>}
        </tbody>
      </table>
    </div>
  );
}
