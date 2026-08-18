import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function SignupOrg() {
  const { signupOrg } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ consultancyName: '', adminName: '', email: '', password: '', phone: '', panNumber: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  function update(k, v) { setForm((f) => ({ ...f, [k]: v })); }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await signupOrg(form);
      navigate('/');
    } catch (err) {
      setError(err.response?.data?.error || 'Signup failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-navy px-4 py-10">
      <div className="w-full max-w-md">
        <div className="flex items-center gap-2 mb-8 justify-center">
          <div className="pathway-dot" />
          <span className="font-display font-extrabold text-2xl text-white">Pravas CRM</span>
        </div>
        <div className="bg-card rounded-2xl p-8 shadow-xl">
          <h1 className="font-display text-xl font-bold mb-1">Start your 14-day free trial</h1>
          <p className="text-sm text-muted mb-6">Set up your consultancy's own Pravas CRM workspace.</p>
          <form onSubmit={handleSubmit} className="space-y-3">
            <Field label="Consultancy name" value={form.consultancyName} onChange={(v) => update('consultancyName', v)} required />
            <Field label="Your name" value={form.adminName} onChange={(v) => update('adminName', v)} required />
            <Field label="Email" type="email" value={form.email} onChange={(v) => update('email', v)} required />
            <Field label="Password" type="password" value={form.password} onChange={(v) => update('password', v)} required />
            <div className="grid grid-cols-2 gap-3">
              <Field label="Phone" value={form.phone} onChange={(v) => update('phone', v)} />
              <Field label="PAN number" value={form.panNumber} onChange={(v) => update('panNumber', v)} />
            </div>
            {error && <p className="text-sm text-danger">{error}</p>}
            <button disabled={loading} type="submit"
              className="w-full bg-gold text-ink rounded-lg py-2.5 text-sm font-bold hover:brightness-95 transition disabled:opacity-60 mt-2">
              {loading ? 'Creating workspace…' : 'Create workspace'}
            </button>
          </form>
        </div>
        <p className="text-center text-sm text-white/70 mt-5">
          Already have a workspace? <Link to="/login" className="text-gold font-semibold">Log in</Link>
        </p>
      </div>
    </div>
  );
}

function Field({ label, value, onChange, type = 'text', required = false }) {
  return (
    <div>
      <label className="block text-xs font-semibold text-muted mb-1">{label}</label>
      <input type={type} required={required} value={value} onChange={(e) => onChange(e.target.value)}
        className="w-full border border-border rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-gold" />
    </div>
  );
}
