import { useEffect, useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import api from '../lib/api';
import StatCard from '../components/StatCard';
import { useAuth } from '../context/AuthContext';

const PIE_COLORS = ['#1B2A4A', '#D9A62E', '#2F9E5B', '#C1493D', '#6B7280', '#2D3F66'];

export default function Dashboard() {
  const { user } = useAuth();
  const [data, setData] = useState(null);

  useEffect(() => {
    api.get('/dashboard/summary').then((r) => setData(r.data));
  }, []);

  if (!data) return <div className="text-muted text-sm">Loading dashboard…</div>;

  const stageOrder = ['PREPARING_DOCS', 'APPLIED', 'CONDITIONAL_OFFER', 'UNCONDITIONAL_OFFER', 'VISA_IN_PROGRESS', 'VISA_APPROVED', 'ENROLLED'];
  const stageData = stageOrder.map((s) => ({
    stage: s.replace(/_/g, ' '),
    count: Number(data.applications.byStage.find((x) => x.stage === s)?.c || 0),
  }));
  const revenueData = [...data.revenue.byMonth].reverse().map((m) => ({ month: m.month, total: Number(m.total) }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-extrabold">Welcome back, {user?.name?.split(' ')[0]}</h1>
        <p className="text-sm text-muted">Here's how your consultancy is performing.</p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Total Enquiries" value={data.leads.total} sub={`${data.leads.conversionRatePercent}% converted`} />
        <StatCard label="Active Students" value={data.students.total} accent />
        <StatCard label="Visas Granted" value={data.applications.visaGrantedCount} />
        <StatCard label="Revenue (NPR)" value={Number(data.revenue.totalNpr).toLocaleString('en-IN')} />
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="bg-card border border-border rounded-xl p-5">
          <h3 className="font-display font-bold mb-4">Application Pipeline (Inquiry → Enrolled)</h3>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={stageData} layout="vertical" margin={{ left: 20 }}>
              <XAxis type="number" hide />
              <YAxis type="category" dataKey="stage" width={140} tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey="count" fill="#1B2A4A" radius={[0, 6, 6, 0]} barSize={18} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="bg-card border border-border rounded-xl p-5">
          <h3 className="font-display font-bold mb-4">Leads by Destination Country</h3>
          <ResponsiveContainer width="100%" height={260}>
            <PieChart>
              <Pie data={data.leads.byDestination} dataKey="c" nameKey="destinationCountry" cx="50%" cy="50%" outerRadius={90} label>
                {data.leads.byDestination.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
              </Pie>
              <Tooltip />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="bg-card border border-border rounded-xl p-5">
          <h3 className="font-display font-bold mb-4">Revenue by Month (NPR)</h3>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={revenueData}>
              <XAxis dataKey="month" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey="total" fill="#D9A62E" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="bg-card border border-border rounded-xl p-5">
          <h3 className="font-display font-bold mb-4">Counselor Productivity</h3>
          <div className="space-y-3">
            {data.counselorProductivity.map((c) => (
              <div key={c.id} className="flex items-center justify-between text-sm">
                <span className="font-medium">{c.name}</span>
                <span className="text-muted">{c.leadsAssigned} leads · {c.leadsConverted} converted</span>
              </div>
            ))}
            {!data.counselorProductivity.length && <p className="text-sm text-muted">No counselors added yet.</p>}
          </div>
          <div className="mt-4 pt-4 border-t border-border text-sm flex justify-between">
            <span className="text-muted">Follow-ups due in next 24h</span>
            <span className="font-bold text-gold">{data.upcomingFollowUpsDue}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
