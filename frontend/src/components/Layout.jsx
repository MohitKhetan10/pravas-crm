import { NavLink, Outlet } from 'react-router-dom';
import {
  LayoutDashboard, Users, GraduationCap, Kanban, Handshake,
  Receipt, MessageSquareText, UserCog, LogOut, Menu, X,
} from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../context/AuthContext';

const NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/leads', label: 'Leads & Enquiries', icon: Users },
  { to: '/students', label: 'Students', icon: GraduationCap },
  { to: '/pipeline', label: 'Application Pipeline', icon: Kanban },
  { to: '/test-prep', label: 'Test Prep & Batches', icon: GraduationCap },
  { to: '/partners', label: 'Partners & Agents', icon: Handshake },
  { to: '/billing', label: 'Billing & Invoices', icon: Receipt },
  { to: '/messaging', label: 'Communication', icon: MessageSquareText },
  { to: '/staff', label: 'Staff', icon: UserCog },
];

export default function Layout() {
  const { user, organization, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="min-h-screen flex bg-bg">
      {/* Sidebar */}
      <aside className={`fixed lg:static z-40 inset-y-0 left-0 w-64 bg-navy text-white flex flex-col transition-transform duration-200
        ${mobileOpen ? 'translate-x-0' : '-translate-x-full'} lg:translate-x-0`}>
        <div className="px-5 py-6 flex items-center gap-2 border-b border-white/10">
          <div className="pathway-dot" />
          <div>
            <div className="font-display font-extrabold text-lg leading-none">Pravas CRM</div>
            <div className="text-[11px] text-white/50 mt-0.5 truncate max-w-[160px]">{organization?.name || 'Loading...'}</div>
          </div>
        </div>
        <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-1">
          {NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors border-l-2 ${
                  isActive
                    ? 'bg-white/10 text-white border-gold'
                    : 'text-white/70 border-transparent hover:bg-white/5 hover:text-white'
                }`
              }
            >
              <Icon size={18} strokeWidth={2} />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="px-3 py-4 border-t border-white/10">
          <div className="px-3 py-2 mb-1">
            <div className="text-sm font-semibold truncate">{user?.name}</div>
            <div className="text-[11px] text-white/50">{user?.role?.replace('_', ' ')}</div>
          </div>
          <button onClick={logout} className="flex items-center gap-2 w-full px-3 py-2 rounded-lg text-sm text-white/70 hover:bg-white/5 hover:text-white">
            <LogOut size={16} /> Log out
          </button>
        </div>
      </aside>

      {mobileOpen && <div className="fixed inset-0 bg-ink/40 z-30 lg:hidden" onClick={() => setMobileOpen(false)} />}

      {/* Main */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="lg:hidden flex items-center justify-between px-4 py-3 bg-card border-b border-border">
          <button onClick={() => setMobileOpen(true)}><Menu size={22} /></button>
          <span className="font-display font-bold">Pravas CRM</span>
          <div className="w-6" />
        </header>
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1400px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
