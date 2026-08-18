import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import api, { assetUrl } from '../../lib/api';

export default function PortalPayments() {
  const [payments, setPayments] = useState([]);
  useEffect(() => { api.get('/portal/payments').then((r) => setPayments(r.data)); }, []);

  const total = payments.reduce((s, p) => s + Number(p.amountNpr), 0);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-extrabold">Payments</h1>
        <p className="text-sm text-muted">Your payment history and receipts.</p>
      </div>

      <div className="bg-card border border-border rounded-xl p-5 flex items-center gap-4">
        <span className="text-xs font-semibold uppercase text-muted">Total paid</span>
        <span className="font-display text-2xl font-extrabold text-gold">NPR {total.toLocaleString('en-IN')}</span>
      </div>

      <div className="space-y-2">
        {payments.map((p) => (
          <div key={p.id} className="bg-card border border-border rounded-xl p-4 flex items-center justify-between gap-3">
            <div>
              <div className="font-medium text-sm">{p.type.replace(/_/g, ' ')}</div>
              <div className="text-xs text-muted">{p.method.replace(/_/g, ' ')} · {p.receiptNumber} · {new Date(p.paidAt).toLocaleDateString()}</div>
            </div>
            <div className="flex items-center gap-3">
              <span className="font-bold text-sm">NPR {Number(p.amountNpr).toLocaleString('en-IN')}</span>
              {p.pdfPath && <a href={assetUrl(p.pdfPath)} target="_blank" rel="noreferrer" className="text-gold"><Download size={16} /></a>}
            </div>
          </div>
        ))}
        {!payments.length && <p className="text-sm text-muted">No payments recorded yet.</p>}
      </div>
    </div>
  );
}
