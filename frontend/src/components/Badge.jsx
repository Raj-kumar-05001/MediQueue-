const VARIANT_CLASSES = {
  active: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  inactive: 'bg-slate-100 text-slate-600 ring-slate-200',
  open: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  closed: 'bg-slate-100 text-slate-600 ring-slate-200',
  pending: 'bg-amber-50 text-amber-700 ring-amber-200',
  confirmed: 'bg-blue-50 text-blue-700 ring-blue-200',
  'checked-in': 'bg-indigo-50 text-indigo-700 ring-indigo-200',
  'in-queue': 'bg-violet-50 text-violet-700 ring-violet-200',
  'in-progress': 'bg-teal-50 text-teal-700 ring-teal-200',
  completed: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  cancelled: 'bg-rose-50 text-rose-700 ring-rose-200',
  'no-show': 'bg-orange-50 text-orange-700 ring-orange-200',
  scheduled: 'bg-sky-50 text-sky-700 ring-sky-200',
  'walk-in': 'bg-purple-50 text-purple-700 ring-purple-200',
  'not-required': 'bg-slate-100 text-slate-600 ring-slate-200',
  refunded: 'bg-amber-50 text-amber-700 ring-amber-200',
};

const LABELS = {
  active: 'Active',
  inactive: 'Inactive',
  open: 'Open',
  closed: 'Closed',
  pending: 'Pending',
  confirmed: 'Confirmed',
  'checked-in': 'Checked In',
  'in-queue': 'In Queue',
  'in-progress': 'In Progress',
  completed: 'Completed',
  cancelled: 'Cancelled',
  'no-show': 'No-Show',
  scheduled: 'Scheduled',
  'walk-in': 'Walk-In',
  'not-required': 'Not Required',
  refunded: 'Refunded',
};

export default function Badge({ status, label, className = '' }) {
  const key =
    typeof status === 'boolean'
      ? status
        ? 'active'
        : 'inactive'
      : String(status || '').toLowerCase();

  const style = VARIANT_CLASSES[key] || 'bg-slate-100 text-slate-700 ring-slate-200';
  const text = label || LABELS[key] || (status ? String(status) : 'Unknown');

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${style} ${className}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current opacity-80" />
      {text}
    </span>
  );
}
