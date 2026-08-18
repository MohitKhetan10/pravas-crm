import { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import api from '../lib/api';
import Badge from '../components/Badge';
import Modal from '../components/Modal';

const TRIGGERS = ['DOCUMENT_MISSING', 'VISA_STAGE_UPDATE', 'CLASS_TIME_CHANGE', 'FOLLOW_UP_DUE', 'PAYMENT_DUE'];
const CHANNELS = ['SMS', 'WHATSAPP', 'EMAIL'];
const TRIGGER_VARS = {
  DOCUMENT_MISSING: '{{studentName}}, {{docLabel}}, {{reason}}',
  VISA_STAGE_UPDATE: '{{studentName}}, {{stage}}',
  CLASS_TIME_CHANGE: '{{studentName}}, {{batchName}}, {{shift}}, {{room}}',
  FOLLOW_UP_DUE: '{{studentName}}',
  PAYMENT_DUE: '{{studentName}}, {{amount}}',
};

export default function Messaging() {
  const [tab, setTab] = useState('log');
  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-extrabold">Communication & Automation</h1>
        <p className="text-sm text-muted">SMS, WhatsApp, and email alerts — sent automatically or on demand.</p>
      </div>
      <div className="flex gap-2 border-b border-border">
        {['log', 'automation rules'].map((t) => (
          <button key={t} onClick={() => setTab(t)}
            className={`px-3 py-2 text-sm font-semibold capitalize border-b-2 -mb-px ${tab === t ? 'border-gold text-ink' : 'border-transparent text-muted'}`}>
            {t}
          </button>
        ))}
      </div>
      {tab === 'log' ? <LogTab /> : <RulesTab />}
    </div>
  );
}

function LogTab() {
  const [logs, setLogs] = useState([]);
  useEffect(() => { api.get('/messaging/logs').then((r) => setLogs(r.data)); }, []);

  return (
    <div className="bg-card border border-border rounded-xl overflow-hidden">
      <table className="w-full text-sm">
        <thead className="bg-navy-soft text-left"><tr>{['Recipient', 'Channel', 'Message', 'Status', 'Sent'].map((h) => <th key={h} className="px-4 py-3 font-semibold text-xs uppercase text-navy">{h}</th>)}</tr></thead>
        <tbody className="divide-y divide-border">
          {logs.map((l) => (
            <tr key={l.id}>
              <td className="px-4 py-3 font-medium">{l.recipientName}<div className="text-xs text-muted">{l.recipientContact}</div></td>
              <td className="px-4 py-3"><Badge value={l.channel} /></td>
              <td className="px-4 py-3 text-muted max-w-md truncate" title={l.content}>{l.content}</td>
              <td className="px-4 py-3"><Badge value={l.status} /></td>
              <td className="px-4 py-3 text-muted">{l.sentAt ? new Date(l.sentAt).toLocaleString() : '—'}</td>
            </tr>
          ))}
          {!logs.length && <tr><td colSpan={5} className="px-4 py-8 text-center text-muted">No messages sent yet.</td></tr>}
        </tbody>
      </table>
    </div>
  );
}

function RulesTab() {
  const [rules, setRules] = useState([]);
  const [createOpen, setCreateOpen] = useState(false);

  async function load() { const { data } = await api.get('/messaging/automation-rules'); setRules(data); }
  useEffect(() => { load(); }, []);

  async function toggle(rule) {
    await api.patch(`/messaging/automation-rules/${rule.id}`, { active: !rule.active });
    load();
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end"><button onClick={() => setCreateOpen(true)} className="flex items-center gap-2 bg-navy text-white px-4 py-2.5 rounded-lg text-sm font-semibold"><Plus size={16} /> New Rule</button></div>
      <div className="space-y-2">
        {rules.map((r) => (
          <div key={r.id} className="bg-card border border-border rounded-xl p-4 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2 mb-1">
                <Badge value={r.trigger} />
                <Badge value={r.channel} />
              </div>
              <p className="text-sm text-muted truncate">{r.messageTemplate}</p>
            </div>
            <button onClick={() => toggle(r)} className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-semibold ${r.active ? 'bg-success-soft text-success' : 'bg-navy-soft text-muted'}`}>
              {r.active ? 'Active' : 'Paused'}
            </button>
          </div>
        ))}
        {!rules.length && <p className="text-sm text-muted">No automation rules yet — messages for document rejections, visa updates, and class changes are only sent once you add rules here.</p>}
      </div>
      <CreateRuleModal open={createOpen} onClose={() => setCreateOpen(false)} onCreated={() => { setCreateOpen(false); load(); }} />
    </div>
  );
}

function CreateRuleModal({ open, onClose, onCreated }) {
  const [form, setForm] = useState({ trigger: 'DOCUMENT_MISSING', channel: 'SMS', messageTemplate: '' });
  const [saving, setSaving] = useState(false);
  function update(k, v) { setForm((f) => ({ ...f, [k]: v })); }
  async function submit(e) {
    e.preventDefault(); setSaving(true);
    try { await api.post('/messaging/automation-rules', form); onCreated(); } finally { setSaving(false); }
  }
  return (
    <Modal open={open} onClose={onClose} title="New automation rule">
      <form onSubmit={submit} className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-muted mb-1">Trigger</label>
            <select value={form.trigger} onChange={(e) => update('trigger', e.target.value)} className="w-full border border-border rounded-lg px-3 py-2 text-sm">
              {TRIGGERS.map((t) => <option key={t} value={t}>{t.replace(/_/g, ' ')}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-muted mb-1">Channel</label>
            <select value={form.channel} onChange={(e) => update('channel', e.target.value)} className="w-full border border-border rounded-lg px-3 py-2 text-sm">
              {CHANNELS.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
        </div>
        <div>
          <label className="block text-xs font-semibold text-muted mb-1">Message template</label>
          <textarea required rows={3} value={form.messageTemplate} onChange={(e) => update('messageTemplate', e.target.value)}
            placeholder={`Hi {{studentName}}, ...`} className="w-full border border-border rounded-lg px-3 py-2 text-sm" />
          <p className="text-xs text-muted mt-1">Available variables: {TRIGGER_VARS[form.trigger]}</p>
        </div>
        <button disabled={saving} className="w-full bg-navy text-white rounded-lg py-2.5 text-sm font-semibold">{saving ? 'Saving…' : 'Create rule'}</button>
      </form>
    </Modal>
  );
}
