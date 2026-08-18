const STYLES = {
  // lead status
  NEW: 'bg-navy-soft text-navy',
  CONTACTED: 'bg-gold-soft text-ink',
  QUALIFIED: 'bg-gold-soft text-ink',
  APPLICATION_STARTED: 'bg-navy-soft text-navy',
  CONVERTED: 'bg-success-soft text-success',
  LOST: 'bg-danger-soft text-danger',
  // document / generic
  PENDING: 'bg-navy-soft text-navy',
  UPLOADED: 'bg-gold-soft text-ink',
  VERIFIED: 'bg-success-soft text-success',
  REJECTED: 'bg-danger-soft text-danger',
  // application stage
  PREPARING_DOCS: 'bg-navy-soft text-navy',
  APPLIED: 'bg-gold-soft text-ink',
  CONDITIONAL_OFFER: 'bg-gold-soft text-ink',
  UNCONDITIONAL_OFFER: 'bg-gold-soft text-ink',
  VISA_IN_PROGRESS: 'bg-navy-soft text-navy',
  VISA_APPROVED: 'bg-success-soft text-success',
  ENROLLED: 'bg-success-soft text-success',
  WITHDRAWN: 'bg-danger-soft text-danger',
  // visa stage / payout
  NOT_STARTED: 'bg-navy-soft text-navy',
  IN_PROGRESS: 'bg-gold-soft text-ink',
  COMPLETED: 'bg-success-soft text-success',
  BLOCKED: 'bg-danger-soft text-danger',
  APPROVED: 'bg-gold-soft text-ink',
  PAID: 'bg-success-soft text-success',
  DONE: 'bg-success-soft text-success',
  MISSED: 'bg-danger-soft text-danger',
  SIMULATED: 'bg-navy-soft text-navy',
  SENT: 'bg-success-soft text-success',
  FAILED: 'bg-danger-soft text-danger',
};

export default function Badge({ value, className = '' }) {
  const style = STYLES[value] || 'bg-navy-soft text-navy';
  return (
    <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold whitespace-nowrap ${style} ${className}`}>
      {String(value || '').replace(/_/g, ' ')}
    </span>
  );
}
