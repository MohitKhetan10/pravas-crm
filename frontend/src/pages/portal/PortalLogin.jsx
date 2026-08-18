import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { GraduationCap } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export default function PortalLogin() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const { user } = await login(phone, password);
      if (user.role !== 'STUDENT') {
        setError('This login is for students only. Staff should use the main login page.');
        return;
      }
      navigate('/portal');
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
          <GraduationCap className="text-gold" size={28} />
          <span className="font-display font-extrabold text-2xl text-white">Student Portal</span>
        </div>
        <div className="bg-card rounded-2xl p-8 shadow-xl">
          <h1 className="font-display text-xl font-bold mb-1">Track your application</h1>
          <p className="text-sm text-muted mb-6">Log in with the phone number your consultancy has on file.</p>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-muted mb-1">Phone number</label>
              <input type="tel" required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="98XXXXXXXX"
                className="w-full border border-border rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-gold" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-muted mb-1">Password</label>
              <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)}
                className="w-full border border-border rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-gold" />
            </div>
            {error && <p className="text-sm text-danger">{error}</p>}
            <button disabled={loading} type="submit"
              className="w-full bg-navy text-white rounded-lg py-2.5 text-sm font-semibold hover:bg-navy-light transition-colors disabled:opacity-60">
              {loading ? 'Logging in…' : 'Log in'}
            </button>
          </form>
          <p className="text-xs text-muted mt-4">
            Don't have a login yet, or forgot your password? Ask your counselor — they can set one up or reset it for you.
          </p>
        </div>
        <p className="text-center text-sm text-white/70 mt-5">
          Consultancy staff? <Link to="/login" className="text-gold font-semibold">Staff login</Link>
        </p>
      </div>
    </div>
  );
}
