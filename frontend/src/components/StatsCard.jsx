const COLOR_MAP = {
  teal: {
    bg: 'bg-teal-50',
    text: 'text-teal-600',
    ring: 'ring-teal-100',
  },
  blue: {
    bg: 'bg-blue-50',
    text: 'text-blue-600',
    ring: 'ring-blue-100',
  },
  emerald: {
    bg: 'bg-emerald-50',
    text: 'text-emerald-600',
    ring: 'ring-emerald-100',
  },
  amber: {
    bg: 'bg-amber-50',
    text: 'text-amber-600',
    ring: 'ring-amber-100',
  },
  violet: {
    bg: 'bg-violet-50',
    text: 'text-violet-600',
    ring: 'ring-violet-100',
  },
  rose: {
    bg: 'bg-rose-50',
    text: 'text-rose-600',
    ring: 'ring-rose-100',
  },
  indigo: {
    bg: 'bg-indigo-50',
    text: 'text-indigo-600',
    ring: 'ring-indigo-100',
  },
};

export default function StatsCard({
  title,
  value,
  subtitle,
  icon: Icon,
  trend,
  trendLabel,
  color = 'teal',
  loading = false,
  onClick,
  className = '',
}) {
  const palette = COLOR_MAP[color] || COLOR_MAP.teal;
  const Wrapper = onClick ? 'button' : 'div';

  return (
    <Wrapper
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`w-full text-left rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition-all ${
        onClick ? 'hover:border-teal-300 hover:shadow-md cursor-pointer' : ''
      } ${className}`}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{title}</p>
          {loading ? (
            <div className="mt-2 h-8 w-24 animate-pulse rounded-lg bg-slate-200" />
          ) : (
            <p className="mt-1.5 text-2xl sm:text-3xl font-bold text-slate-900 tabular-nums">
              {value ?? 0}
            </p>
          )}
        </div>
        {Icon && (
          <div
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ring-1 ${palette.bg} ${palette.text} ${palette.ring}`}
          >
            <Icon className="h-5 w-5" />
          </div>
        )}
      </div>

      {(subtitle || trend !== undefined || trendLabel) && (
        <div className="mt-3 flex items-center justify-between gap-2 text-xs">
          {loading ? (
            <div className="h-4 w-32 animate-pulse rounded bg-slate-100" />
          ) : (
            <>
              {subtitle && <span className="text-slate-500 truncate">{subtitle}</span>}
              {(trend !== undefined || trendLabel) && (
                <span
                  className={`inline-flex items-center font-semibold ${
                    typeof trend === 'number' && trend < 0
                      ? 'text-rose-600'
                      : 'text-emerald-600'
                  }`}
                >
                  {typeof trend === 'number' ? `${trend > 0 ? '+' : ''}${trend}%` : trend}{' '}
                  {trendLabel}
                </span>
              )}
            </>
          )}
        </div>
      )}
    </Wrapper>
  );
}
