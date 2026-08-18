import { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import api from '../lib/api';
import Badge from '../components/Badge';
import Modal from '../components/Modal';

export default function Staff() {
  const [staff, setStaff] = useState([]);
  const [createOpen, setCreateOpen] = useState(false);
  async function load() { const { data } = await api.get('/auth/staff'); setStaff(data); }
  useEffect(() => { load(); }, []);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold">Staff</h1>
          <p className="text-sm text-muted">Counselors and admins who can access this workspace.</p>
        </div>
        <button onClick={() => setCreateOpen(true)} className="flex items-center gap-2 bg-navy text-white px-4 py-2.5 rounded-lg text-sm font-semibold hover:bg-navy-light">
          <Plus size={16} /> Add Staff
        </button>
      </div>

      <div className="bg-card border border-border rounded-xl overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-navy-soft text-left"><tr>{['Name', 'Email', 'Role', 'Phone', 'Status'].map((h) => <th key={h} className="px-4 py-3 font-semibold text-xs uppercase text-navy">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-border">
            {staff.map((s) => (
              <tr key={s.id}>
                <td className="px-4 py-3 font-medium">{s.name}</td>
                <td className="px-4 py-3 text-muted">{s.email}</td>
                <td className="px-4 py-3"><Badge value={s.role} /></td>
                <td className="px-4 py-3 text-muted">{s.phone || '—'}</td>
                <td className="px-4 py-3">{s.isActive ? <Badge value="VERIFIED" className="!bg-success-soft !text-success" /> : <Badge value="REJECTED" />}</td>
              </tr>
            ))}
            {!staff.length && <tr><td colSpan={5} className="px-4 py-8 text-center text-muted">No staff added yet.</td></tr>}
          </tbody>
        </table>
      </div>

      <CreateStaffModal open={createOpen} onClose={() => setCreateOpen(false)} onCreated={() => { setCreateOpen(false); load(); }} />
    </div>
  );
}

function CreateStaffModal({ open, onClose, onCreated }) {
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'COUNSELOR', phone: '' });
  const [saving, setSaving] = useState(false);
  function update(k, v) { setForm((f) => ({ ...f, [k]: v })); }
  async function submit(e) {
    e.preventDefault(); setSaving(true);
    try { await api.post('/auth/staff', form); onCreated(); } finally { setSaving(false); }
  }
  return (
    <Modal open={open} onClose={onClose} title="Add staff member">
      <form onSubmit={submit} className="space-y-3">
        <div><label className="block text-xs font-semibold text-muted mb-1">Name</label><input required value={form.name} onChange={(e) => update('name', e.target.value)} className="w-full border border-border rounded-lg px-3 py-2 text-sm" /></div>
        <div><label className="block text-xs font-semibold text-muted mb-1">Email</label><input required type="email" value={form.email} onChange={(e) => update('email', e.target.value)} className="w-full border border-border rounded-lg px-3 py-2 text-sm" /></div>
        <div><label className="block text-xs font-semibold text-muted mb-1">Temporary password</label><input required value={form.password} onChange={(e) => update('password', e.target.value)} className="w-full border border-border rounded-lg px-3 py-2 text-sm" /></div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="block text-xs font-semibold text-muted mb-1">Role</label><select value={form.role} onChange={(e) => update('role', e.target.value)} className="w-full border border-border rounded-lg px-3 py-2 text-sm">{['COUNSELOR', 'ORG_ADMIN', 'SUB_AGENT'].map((r) => <option key={r} value={r}>{r.replace('_', ' ')}</option>)}</select></div>
          <div><label className="block text-xs font-semibold text-muted mb-1">Phone</label><input value={form.phone} onChange={(e) => update('phone', e.target.value)} className="w-full border border-border rounded-lg px-3 py-2 text-sm" /></div>
        </div>
        <button disabled={saving} className="w-full bg-navy text-white rounded-lg py-2.5 text-sm font-semibold">{saving ? 'Saving…' : 'Add staff member'}</button>
      </form>
    </Modal>
  );
}
