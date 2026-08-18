import { useEffect, useState } from 'react';
import { Phone, Mail, MapPin } from 'lucide-react';
import api from '../../lib/api';
import { useAuth } from '../../context/AuthContext';

export default function PortalHome() {
  const { user } = useAuth();
  const [profile, setProfile] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [applications, setApplications] = useState([]);

  useEffect(() => {
    api.get('/portal/me').then((r) => setProfile(r.data));
    api.get('/portal/documents').then((r) => setDocuments(r.data));
    api.get('/portal/applications').then((r) => setApplications(r.data));
  }, []);

  if (!profile) return <p className="text-sm text-muted">Loading…</p>;

  const verifiedDocs = documents.filter((d) => d.status === 'VERIFIED').length;
  const activeApp = applications[0];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-extrabold">Hi, {user?.name?.split(' ')[0]}</h1>
        <p className="text-sm text-muted">Here's where things stand with your application.</p>
      </div>

      <div className="grid sm:grid-cols-2 gap-4">
        <div className="bg-card border border-border rounded-xl p-5">
          <span className="text-xs font-semibold uppercase text-muted">Documents ready</span>
          <div className="font-display text-3xl font-extrabold text-gold mt-1">{verifiedDocs}/{documents.length}</div>
          <div className="mt-3 h-1.5 rounded-full bg-navy-soft overflow-hidden">
            <div className="h-full bg-gold" style={{ width: `${documents.length ? (verifiedDocs / documents.length) * 100 : 0}%` }} />
          </div>
        </div>
        <div className="bg-card border border-border rounded-xl p-5">
          <span className="text-xs font-semibold uppercase text-muted">Destination</span>
          <div className="font-display text-2xl font-extrabold mt-1">{profile.destinationCountry || '—'}</div>
          <div className="text-sm text-muted mt-1">{profile.courseInterest}</div>
        </div>
      </div>

      {activeApp && (
        <div className="bg-card border border-border rounded-xl p-5">
          <span className="text-xs font-semibold uppercase text-muted">Current application</span>
          <div className="font-display font-bold mt-1">{activeApp.institutionName}</div>
          <div className="text-sm text-muted">{activeApp.courseName} · {activeApp.intake}</div>
          <div className="mt-2 inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-navy-soft text-navy">
            {activeApp.stage.replace(/_/g, ' ')}
          </div>
        </div>
      )}

      <div className="bg-navy text-white rounded-xl p-5">
        <span className="text-xs font-semibold uppercase text-white/60">Your consultancy</span>
        <div className="font-display font-bold text-lg mt-1">{profile.consultancy.name}</div>
        <div className="mt-3 space-y-1.5 text-sm text-white/80">
          {profile.consultancy.phone && <div className="flex items-center gap-2"><Phone size={14} /> {profile.consultancy.phone}</div>}
          {profile.consultancy.email && <div className="flex items-center gap-2"><Mail size={14} /> {profile.consultancy.email}</div>}
          {profile.consultancy.address && <div className="flex items-center gap-2"><MapPin size={14} /> {profile.consultancy.address}</div>}
        </div>
      </div>
    </div>
  );
}
