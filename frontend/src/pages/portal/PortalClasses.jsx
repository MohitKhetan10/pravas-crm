import { useEffect, useState } from 'react';
import api from '../../lib/api';
import Badge from '../../components/Badge';

export default function PortalClasses() {
  const [batches, setBatches] = useState([]);
  const [attendance, setAttendance] = useState([]);
  const [mockResults, setMockResults] = useState([]);

  useEffect(() => {
    api.get('/portal/batches').then((r) => setBatches(r.data));
    api.get('/portal/attendance').then((r) => setAttendance(r.data));
    api.get('/portal/mock-results').then((r) => setMockResults(r.data));
  }, []);

  const presentCount = attendance.filter((a) => a.status === 'PRESENT').length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-extrabold">Classes</h1>
        <p className="text-sm text-muted">Your enrolled batches, attendance, and mock test results.</p>
      </div>

      <div className="grid sm:grid-cols-2 gap-4">
        {batches.map((b) => (
          <div key={b.id} className="bg-card border border-border rounded-xl p-5">
            <div className="flex items-center justify-between mb-1">
              <span className="font-display font-bold">{b.name}</span>
              <Badge value={b.examType} />
            </div>
            <div className="text-sm text-muted">{b.shift} shift · {b.roomName}</div>
            <div className="text-sm text-muted">Trainer: {b.trainerName}</div>
          </div>
        ))}
        {!batches.length && <p className="text-sm text-muted col-span-2">You're not enrolled in any batches yet.</p>}
      </div>

      {attendance.length > 0 && (
        <div>
          <h3 className="font-display font-bold text-sm mb-2">Recent attendance ({presentCount}/{attendance.length} present)</h3>
          <div className="bg-card border border-border rounded-xl overflow-hidden">
            <table className="w-full text-sm">
              <tbody className="divide-y divide-border">
                {attendance.slice(0, 10).map((a) => (
                  <tr key={a.id}>
                    <td className="px-4 py-2.5">{a.batchName}</td>
                    <td className="px-4 py-2.5 text-muted">{new Date(a.date).toLocaleDateString()}</td>
                    <td className="px-4 py-2.5 text-right"><Badge value={a.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {mockResults.length > 0 && (
        <div>
          <h3 className="font-display font-bold text-sm mb-2">Mock test results</h3>
          <div className="space-y-2">
            {mockResults.map((r) => (
              <div key={r.id} className="bg-card border border-border rounded-xl p-4 flex items-center justify-between">
                <div>
                  <div className="font-medium text-sm">{r.title}</div>
                  <div className="text-xs text-muted">{new Date(r.testDate).toLocaleDateString()} · L{r.scoreBreakdown?.listening ?? '-'} R{r.scoreBreakdown?.reading ?? '-'} W{r.scoreBreakdown?.writing ?? '-'} S{r.scoreBreakdown?.speaking ?? '-'}</div>
                </div>
                <span className="font-display text-xl font-extrabold text-gold">{r.overallScore}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
