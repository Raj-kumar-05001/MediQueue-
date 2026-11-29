import React from 'react';

const STATUS_STYLES = {
  pending: {
    badge: 'bg-yellow-50 text-yellow-800 border-yellow-200',
    dot: 'bg-yellow-500',
    label: 'Pending',
  },
  confirmed: {
    badge: 'bg-blue-50 text-blue-700 border-blue-200',
    dot: 'bg-blue-500',
    label: 'Confirmed',
  },
  'checked-in': {
    badge: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    dot: 'bg-indigo-500',
    label: 'Checked In',
  },
  'in-queue': {
    badge: 'bg-purple-50 text-purple-700 border-purple-200',
    dot: 'bg-purple-500',
    pulse: true,
    label: 'In Queue',
  },
  'in-progress': {
    badge: 'bg-orange-50 text-orange-700 border-orange-200',
    dot: 'bg-orange-500',
    pulse: true,
    label: 'In Progress',
  },
  completed: {
    badge: 'bg-green-50 text-green-700 border-green-200',
    dot: 'bg-green-500',
    label: 'Completed',
  },
  cancelled: {
    badge: 'bg-red-50 text-red-700 border-red-200',
    dot: 'bg-red-500',
    label: 'Cancelled',
  },
  'no-show': {
    badge: 'bg-gray-100 text-gray-700 border-gray-200',
    dot: 'bg-gray-500',
    label: 'No Show',
  },
  waiting: {
    badge: 'bg-yellow-50 text-yellow-800 border-yellow-200',
    dot: 'bg-yellow-500',
    label: 'Waiting',
  },
  called: {
    badge: 'bg-blue-50 text-blue-700 border-blue-200',
    dot: 'bg-blue-500',
    pulse: true,
    label: 'Called',
  },
  skipped: {
    badge: 'bg-gray-100 text-gray-700 border-gray-200',
    dot: 'bg-gray-500',
    label: 'Skipped',
  },
  open: {
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dot: 'bg-emerald-500',
    pulse: true,
    label: 'Open',
  },
  paused: {
    badge: 'bg-amber-50 text-amber-800 border-amber-200',
    dot: 'bg-amber-500',
    label: 'Paused',
  },
  closed: {
    badge: 'bg-slate-100 text-slate-700 border-slate-200',
    dot: 'bg-slate-500',
    label: 'Closed',
  },
  'not-started': {
    badge: 'bg-slate-100 text-slate-600 border-slate-200',
    dot: 'bg-slate-400',
    label: 'Not Started',
  },
  captured: {
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dot: 'bg-emerald-500',
    label: 'Paid',
  },
  authorized: {
    badge: 'bg-blue-50 text-blue-700 border-blue-200',
    dot: 'bg-blue-500',
    label: 'Authorized',
  },
  created: {
    badge: 'bg-amber-50 text-amber-800 border-amber-200',
    dot: 'bg-amber-500',
    label: 'Initiated',
  },
  failed: {
    badge: 'bg-rose-50 text-rose-700 border-rose-200',
    dot: 'bg-rose-500',
    label: 'Failed',
  },
  refunded: {
    badge: 'bg-purple-50 text-purple-700 border-purple-200',
    dot: 'bg-purple-500',
    label: 'Refunded',
  },
  'not-required': {
    badge: 'bg-slate-100 text-slate-600 border-slate-200',
    dot: 'bg-slate-400',
    label: 'Not Required',
  },
};

const SIZE_CLASSES = {
  sm: 'px-2.5 py-0.5 text-xs',
  md: 'px-3 py-1 text-xs sm:text-sm',
};

function normalizeStatusKey(rawStatus) {
  if (!rawStatus) return 'pending';
  return String(rawStatus)
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, '-');
}

function formatFallbackLabel(key) {
  return key
    .split('-')
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

const StatusBadge = ({
  status = 'pending',
  size = 'sm',
  showDot = true,
  className = '',
}) => {
  const key = normalizeStatusKey(status);
  const config = STATUS_STYLES[key] || {
    badge: 'bg-gray-100 text-gray-700 border-gray-200',
    dot: 'bg-gray-500',
    label: formatFallbackLabel(key),
  };

  const sizeClass = SIZE_CLASSES[size] || SIZE_CLASSES.sm;

  return (
    <span
      className={`inline-flex items-center gap-1.5 font-semibold rounded-full border whitespace-nowrap transition-colors ${sizeClass} ${config.badge} ${className}`}
    >
      {showDot && (
        <span className="relative flex h-2 w-2 flex-shrink-0">
          {config.pulse && (
            <span
              className={`absolute inline-flex h-full w-full rounded-full opacity-75 animate-ping ${config.dot}`}
            />
          )}
          <span
            className={`relative inline-flex rounded-full h-2 w-2 ${config.dot}`}
          />
        </span>
      )}
      <span>{config.label}</span>
    </span>
  );
};

export default StatusBadge;
