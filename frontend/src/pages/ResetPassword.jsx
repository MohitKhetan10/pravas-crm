import { useState } from 'react';
import { Link, useSearchParams, useNavigate } from 'react-router-dom';
import api from '../lib/api';

export default function ResetPassword() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const token = searchParams.get('token') || '';
  const [newPassword, setNewPassword] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await api.post('/auth/reset-password', { token, newPassword });
      setDone(true);
      setTimeout(() => navigate('/login'), 2000);
    } catch (err) {
      setError(err.response?.data?.error || 'Could not reset password');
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
          {!token ? (
            <p className="text-sm text-danger">This reset link is missing its token. Please use the link from your email.</p>
          ) : done ? (
            <>
              <h1 className="font-display text-xl font-bold mb-2">Password updated</h1>
              <p className="text-sm text-muted">Redirecting you to login…</p>
            </>
          ) : (
            <>
              <h1 className="font-display text-xl font-bold mb-1">Set a new password</h1>
              <form onSubmit={submit} className="space-y-4 mt-4">
                <div>
                  <label className="block text-xs font-semibold text-muted mb-1">New password</label>
                  <input type="password" required minLength={8} value={newPassword} onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full border border-border rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-gold" />
                </div>
                {error && <p className="text-sm text-danger">{error}</p>}
                <button disabled={loading} type="submit"
                  className="w-full bg-navy text-white rounded-lg py-2.5 text-sm font-semibold hover:bg-navy-light disabled:opacity-60">
                  {loading ? 'Saving…' : 'Update password'}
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
