import { useEffect, useState } from 'react';
import { Plus, Download } from 'lucide-react';
import api, { assetUrl } from '../lib/api';
import Modal from '../components/Modal';

const TYPES = ['TUITION_DEPOSIT', 'TRANSLATION_FEE', 'PROCESSING_FEE', 'TEST_PREP_FEE', 'APPLICATION_FEE', 'OTHER'];
const METHODS = ['CASH', 'BANK_TRANSFER', 'ESEWA', 'KHALTI', 'CARD', 'OTHER'];

export default function Billing() {
  const [tab, setTab] = useState('payments');
  const [payments, setPayments] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [createOpen, setCreateOpen] = useState(false);

  async function load() {
    const [p, i] = await Promise.all([api.get('/billing/payments'), api.get('/billing/invoices')]);
    setPayments(p.data); setInvoices(i.data);
  }
  useEffect(() => { load(); }, []);

  const totalRevenue = payments.reduce((s, p) => s + Number(p.amountNpr), 0);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold">Billing & Invoices</h1>
          <p className="text-sm text-muted">Fee collection, receipts, and IRD-compliant VAT invoices.</p>
        </div>
        <button onClick={() => setCreateOpen(true)} className="flex items-center gap-2 bg-navy text-white px-4 py-2.5 rounded-lg text-sm font-semibold hover:bg-navy-light">
          <Plus size={16} /> Record Payment
        </button>
      </div>

      <div className="bg-card border border-border rounded-xl p-5 flex items-center gap-4">
        <span className="text-xs font-semibold uppercase text-muted">Total collected</span>
        <span className="font-display text-2xl font-extrabold text-gold">NPR {totalRevenue.toLocaleString('en-IN')}</span>
      </div>

      <div className="flex gap-2 border-b border-border">
        {['payments', 'invoices'].map((t) => (
          <button key={t} onClick={() => setTab(t)}
            className={`px-3 py-2 text-sm font-semibold capitalize border-b-2 -mb-px ${tab === t ? 'border-gold text-ink' : 'border-transparent text-muted'}`}>
            {t}
          </button>
        ))}
      </div>

      {tab === 'payments' ? (
        <div className="bg-card border border-border rounded-xl overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-navy-soft text-left"><tr>{['Student', 'Type', 'Method', 'Receipt #', 'Amount (NPR)', 'Date'].map((h) => <th key={h} className="px-4 py-3 font-semibold text-xs uppercase text-navy">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-border">
              {payments.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-3 font-medium">{p.studentName}</td>
                  <td className="px-4 py-3">{p.type.replace(/_/g, ' ')}</td>
                  <td className="px-4 py-3 text-muted">{p.method.replace(/_/g, ' ')}</td>
                  <td className="px-4 py-3 text-muted">{p.receiptNumber}</td>
                  <td className="px-4 py-3 font-semibold">{Number(p.amountNpr).toLocaleString('en-IN')}</td>
                  <td className="px-4 py-3 text-muted">{new Date(p.paidAt).toLocaleDateString()}</td>
                </tr>
              ))}
              {!payments.length && <tr><td colSpan={6} className="px-4 py-8 text-center text-muted">No payments recorded yet.</td></tr>}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="bg-card border border-border rounded-xl overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-navy-soft text-left"><tr>{['Invoice #', 'Student', 'Subtotal', 'VAT', 'Total (NPR)', 'Issued', ''].map((h) => <th key={h} className="px-4 py-3 font-semibold text-xs uppercase text-navy">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-border">
              {invoices.map((i) => (
                <tr key={i.id}>
                  <td className="px-4 py-3 font-medium">{i.invoiceNumber}</td>
                  <td className="px-4 py-3">{i.studentName}</td>
                  <td className="px-4 py-3 text-muted">{Number(i.subtotalNpr).toLocaleString('en-IN')}</td>
                  <td className="px-4 py-3 text-muted">{Number(i.vatAmountNpr).toLocaleString('en-IN')} ({i.vatPercent}%)</td>
                  <td className="px-4 py-3 font-semibold">{Number(i.totalNpr).toLocaleString('en-IN')}</td>
                  <td className="px-4 py-3 text-muted">{new Date(i.issuedAt).toLocaleDateString()}</td>
                  <td className="px-4 py-3 text-right">
                    {i.pdfPath && <a href={assetUrl(i.pdfPath)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-gold"><Download size={14} /> PDF</a>}
                  </td>
                </tr>
              ))}
              {!invoices.length && <tr><td colSpan={7} className="px-4 py-8 text-center text-muted">No invoices issued yet.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      <RecordPaymentModal open={createOpen} onClose={() => setCreateOpen(false)} onCreated={() => { setCreateOpen(false); load(); }} />
    </div>
  );
}

function RecordPaymentModal({ open, onClose, onCreated }) {
  const [students, setStudents] = useState([]);
  const [form, setForm] = useState({ studentId: '', type: 'PROCESSING_FEE', amountNpr: '', method: 'CASH', notes: '' });
  const [saving, setSaving] = useState(false);

  useEffect(() => { if (open) api.get('/students').then((r) => setStudents(r.data)); }, [open]);
  function update(k, v) { setForm((f) => ({ ...f, [k]: v })); }

  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/billing/payments', { ...form, amountNpr: Number(form.amountNpr) });
      setForm({ studentId: '', type: 'PROCESSING_FEE', amountNpr: '', method: 'CASH', notes: '' });
      onCreated();
    } finally { setSaving(false); }
  }

  return (
    <Modal open={open} onClose={onClose} title="Record a payment">
      <form onSubmit={submit} className="space-y-3">
        <div>
          <label className="block text-xs font-semibold text-muted mb-1">Student</label>
          <select required value={form.studentId} onChange={(e) => update('studentId', e.target.value)} className="w-full border border-border rounded-lg px-3 py-2 text-sm">
            <option value="">Select student…</option>
            {students.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-muted mb-1">Fee type</label>
            <select value={form.type} onChange={(e) => update('type', e.target.value)} className="w-full border border-border rounded-lg px-3 py-2 text-sm">
              {TYPES.map((t) => <option key={t} value={t}>{t.replace(/_/g, ' ')}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-muted mb-1">Method</label>
            <select value={form.method} onChange={(e) => update('method', e.target.value)} className="w-full border border-border rounded-lg px-3 py-2 text-sm">
              {METHODS.map((m) => <option key={m} value={m}>{m.replace(/_/g, ' ')}</option>)}
            </select>
          </div>
        </div>
        <div>
          <label className="block text-xs font-semibold text-muted mb-1">Amount (NPR)</label>
          <input required type="number" value={form.amountNpr} onChange={(e) => update('amountNpr', e.target.value)} className="w-full border border-border rounded-lg px-3 py-2 text-sm" />
        </div>
        <p className="text-xs text-muted bg-navy-soft rounded-lg px-3 py-2">A VAT invoice PDF (13% on processing/translation/test-prep/application fees) will be generated automatically.</p>
        <button disabled={saving} className="w-full bg-navy text-white rounded-lg py-2.5 text-sm font-semibold">{saving ? 'Recording…' : 'Record payment & generate invoice'}</button>
      </form>
    </Modal>
  );
}
