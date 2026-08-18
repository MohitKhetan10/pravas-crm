import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import Layout from './components/Layout';
import PortalLayout from './components/PortalLayout';
import Login from './pages/Login';
import SignupOrg from './pages/SignupOrg';
import ForgotPassword from './pages/ForgotPassword';
import ResetPassword from './pages/ResetPassword';
import Dashboard from './pages/Dashboard';
import Leads from './pages/Leads';
import Students from './pages/Students';
import Pipeline from './pages/Pipeline';
import TestPrep from './pages/TestPrep';
import Partners from './pages/Partners';
import Billing from './pages/Billing';
import Messaging from './pages/Messaging';
import Staff from './pages/Staff';
import PortalLogin from './pages/portal/PortalLogin';
import PortalHome from './pages/portal/PortalHome';
import PortalDocuments from './pages/portal/PortalDocuments';
import PortalApplications from './pages/portal/PortalApplications';
import PortalClasses from './pages/portal/PortalClasses';
import PortalPayments from './pages/portal/PortalPayments';

function StaffRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="min-h-screen flex items-center justify-center text-sm text-muted">Loading…</div>;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role === 'STUDENT') return <Navigate to="/portal" replace />;
  return children;
}

function StudentRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="min-h-screen flex items-center justify-center text-sm text-muted">Loading…</div>;
  if (!user) return <Navigate to="/portal/login" replace />;
  if (user.role !== 'STUDENT') return <Navigate to="/" replace />;
  return children;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/signup" element={<SignupOrg />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/portal/login" element={<PortalLogin />} />

      <Route element={<StaffRoute><Layout /></StaffRoute>}>
        <Route path="/" element={<Dashboard />} />
        <Route path="/leads" element={<Leads />} />
        <Route path="/students" element={<Students />} />
        <Route path="/pipeline" element={<Pipeline />} />
        <Route path="/test-prep" element={<TestPrep />} />
        <Route path="/partners" element={<Partners />} />
        <Route path="/billing" element={<Billing />} />
        <Route path="/messaging" element={<Messaging />} />
        <Route path="/staff" element={<Staff />} />
      </Route>

      <Route element={<StudentRoute><PortalLayout /></StudentRoute>}>
        <Route path="/portal" element={<PortalHome />} />
        <Route path="/portal/documents" element={<PortalDocuments />} />
        <Route path="/portal/applications" element={<PortalApplications />} />
        <Route path="/portal/classes" element={<PortalClasses />} />
        <Route path="/portal/payments" element={<PortalPayments />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
