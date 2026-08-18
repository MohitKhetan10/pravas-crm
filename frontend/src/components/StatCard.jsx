export default function StatCard({ label, value, sub, accent = false }) {
  return (
    <div className="bg-card border border-border rounded-xl p-5 flex flex-col gap-1">
      <span className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</span>
      <span className={`font-display text-3xl font-extrabold ${accent ? 'text-gold' : 'text-ink'}`}>{value}</span>
      {sub && <span className="text-xs text-muted">{sub}</span>}
    </div>
  );
}
