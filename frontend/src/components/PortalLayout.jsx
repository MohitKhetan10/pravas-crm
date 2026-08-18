import { Outlet, NavLink } from 'react-router-dom';
import { GraduationCap, LogOut } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const TABS = [
  { to: '/portal', label: 'Overview', end: true },
  { to: '/portal/documents', label: 'Documents' },
  { to: '/portal/applications', label: 'Applications' },
  { to: '/portal/classes', label: 'Classes' },
  { to: '/portal/payments', label: 'Payments' },
];

export default function PortalLayout() {
  const { user, organization, logout } = useAuth();

  return (
    <div className="min-h-screen bg-bg">
      <header className="bg-navy text-white">
        <div className="max-w-3xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <GraduationCap className="text-gold" size={22} />
            <div>
              <div className="font-display font-bold text-sm leading-none">{organization?.name}</div>
              <div className="text-[11px] text-white/50 mt-0.5">Student Portal</div>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-sm hidden sm:inline">{user?.name}</span>
            <button onClick={logout} className="text-white/70 hover:text-white"><LogOut size={18} /></button>
          </div>
        </div>
        <nav className="max-w-3xl mx-auto px-4 flex gap-1 overflow-x-auto">
          {TABS.map(({ to, label, end }) => (
            <NavLink key={to} to={to} end={end}
              className={({ isActive }) =>
                `px-3 py-2.5 text-sm font-medium whitespace-nowrap border-b-2 ${isActive ? 'border-gold text-white' : 'border-transparent text-white/60 hover:text-white'}`
              }>
              {label}
            </NavLink>
          ))}
        </nav>
      </header>
      <main className="max-w-3xl mx-auto px-4 py-6">
        <Outlet />
      </main>
    </div>
  );
}
