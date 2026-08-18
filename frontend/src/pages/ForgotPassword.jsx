import { useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../lib/api';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setLoading(true);
    try {
      await api.post('/auth/forgot-password', { email });
      setSent(true);
    } finally { setLoading(false); }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-navy px-4">
      <div className="w-full max-w-sm">
        <div className="flex items-center gap-2 mb-8 justify-center">
          <div className="pathway-dot" />
          <span className="font-display font-extrabold text-2xl text-white">Pravas CRM</span>
        </div>
        <div className="bg-card rounded-2xl p-8 shadow-xl">
          {sent ? (
            <>
              <h1 className="font-display text-xl font-bold mb-2">Check your email</h1>
              <p className="text-sm text-muted">If that address is registered, we've sent a link to reset your password. It's valid for 1 hour.</p>
            </>
          ) : (
            <>
              <h1 className="font-display text-xl font-bold mb-1">Reset your password</h1>
              <p className="text-sm text-muted mb-6">Enter your account email and we'll send you a reset link.</p>
              <form onSubmit={submit} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-muted mb-1">Email</label>
                  <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)}
                    className="w-full border border-border rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-gold" />
                </div>
                <button disabled={loading} type="submit"
                  className="w-full bg-navy text-white rounded-lg py-2.5 text-sm font-semibold hover:bg-navy-light disabled:opacity-60">
                  {loading ? 'Sending…' : 'Send reset link'}
                </button>
              </form>
            </>
          )}
        </div>
        <p className="text-center text-sm text-white/70 mt-5">
          <Link to="/login" className="text-gold font-semibold">Back to login</Link>
        </p>
      </div>
    </div>
  );
}
