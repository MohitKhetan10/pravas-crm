import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('admin@himalayaglobal.example');
  const [password, setPassword] = useState('demo1234');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(email, password);
      navigate('/');
    } catch (err) {
      setError(err.response?.data?.error || 'Login failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-navy px-4">
      <div className="w-full max-w-sm">
        <div className="flex items-center gap-2 mb-8 justify-center">
          <div className="pathway-dot" />
          <span className="font-display font-extrabold text-2xl text-white">Pravas CRM</span>
        </div>
        <div className="bg-card rounded-2xl p-8 shadow-xl">
          <h1 className="font-display text-xl font-bold mb-1">Welcome back</h1>
          <p className="text-sm text-muted mb-6">Log in to your consultancy's workspace.</p>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-muted mb-1">Email</label>
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)}
                className="w-full border border-border rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-gold" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-muted mb-1">Password</label>
              <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)}
                className="w-full border border-border rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-gold" />
              <Link to="/forgot-password" className="text-xs text-muted hover:text-ink mt-1 inline-block">Forgot password?</Link>
            </div>
            {error && <p className="text-sm text-danger">{error}</p>}
            <button disabled={loading} type="submit"
              className="w-full bg-navy text-white rounded-lg py-2.5 text-sm font-semibold hover:bg-navy-light transition-colors disabled:opacity-60">
              {loading ? 'Logging in…' : 'Log in'}
            </button>
          </form>
          <p className="text-xs text-muted mt-3 bg-navy-soft rounded-lg p-3">
            Demo login pre-filled: <b>admin@himalayaglobal.example</b> / <b>demo1234</b>
          </p>
        </div>
        <p className="text-center text-sm text-white/70 mt-5">
          New consultancy? <Link to="/signup" className="text-gold font-semibold">Start your free trial</Link>
        </p>
        <p className="text-center text-sm text-white/50 mt-2">
          Student? <Link to="/portal/login" className="text-gold font-semibold">Go to Student Portal</Link>
        </p>
      </div>
    </div>
  );
}
