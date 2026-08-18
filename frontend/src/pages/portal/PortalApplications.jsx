import { useEffect, useState } from 'react';
import api from '../../lib/api';
import Badge from '../../components/Badge';

const VISA_STAGE_LABEL = { FINANCIAL_DOCUMENTATION: 'Financial Documentation', MEDICAL_CHECK: 'Medical Check', BIOMETRICS: 'Biometrics', VISA_LODGEMENT: 'Visa Lodgement', VISA_DECISION: 'Visa Decision' };

export default function PortalApplications() {
  const [applications, setApplications] = useState(null);

  useEffect(() => { api.get('/portal/applications').then((r) => setApplications(r.data)); }, []);

  if (!applications) return <p className="text-sm text-muted">Loading…</p>;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-extrabold">Applications</h1>
        <p className="text-sm text-muted">Your university applications and visa progress.</p>
      </div>

      <div className="space-y-4">
        {applications.map((app) => (
          <div key={app.id} className="bg-card border border-border rounded-xl p-5">
            <div className="flex items-start justify-between gap-3 flex-wrap">
              <div>
                <div className="font-display font-bold">{app.institutionName}</div>
                <div className="text-sm text-muted">{app.courseName} · {app.institutionCountry} · {app.intake}</div>
              </div>
              <Badge value={app.stage} />
            </div>

            {app.visaStages?.length > 0 && (
              <div className="mt-4 pt-4 border-t border-border space-y-2">
                {app.visaStages.map((vs) => (
                  <div key={vs.id} className="flex items-center justify-between text-sm">
                    <span>{VISA_STAGE_LABEL[vs.stageType]}</span>
                    <Badge value={vs.status} />
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
        {!applications.length && <p className="text-sm text-muted">No applications started yet — your counselor will create one once your documents are ready.</p>}
      </div>
    </div>
  );
}
