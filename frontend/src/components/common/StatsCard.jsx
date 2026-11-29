import React from 'react';
import { FiTrendingUp, FiTrendingDown } from 'react-icons/fi';

const COLOR_MAP = {
  teal: {
    iconWrap: 'bg-teal-50 text-teal-600 border-teal-100',
    accent: 'hover:border-teal-200',
  },
  blue: {
    iconWrap: 'bg-blue-50 text-blue-600 border-blue-100',
    accent: 'hover:border-blue-200',
  },
  indigo: {
    iconWrap: 'bg-indigo-50 text-indigo-600 border-indigo-100',
    accent: 'hover:border-indigo-200',
  },
  purple: {
    iconWrap: 'bg-purple-50 text-purple-600 border-purple-100',
    accent: 'hover:border-purple-200',
  },
  green: {
    iconWrap: 'bg-green-50 text-green-600 border-green-100',
    accent: 'hover:border-green-200',
  },
  emerald: {
    iconWrap: 'bg-emerald-50 text-emerald-600 border-emerald-100',
    accent: 'hover:border-emerald-200',
  },
  orange: {
    iconWrap: 'bg-orange-50 text-orange-600 border-orange-100',
    accent: 'hover:border-orange-200',
  },
  yellow: {
    iconWrap: 'bg-yellow-50 text-yellow-600 border-yellow-100',
    accent: 'hover:border-yellow-200',
  },
  red: {
    iconWrap: 'bg-red-50 text-red-600 border-red-100',
    accent: 'hover:border-red-200',
  },
  gray: {
    iconWrap: 'bg-slate-100 text-slate-600 border-slate-200',
    accent: 'hover:border-slate-300',
  },
};

function parseTrend(trend) {
  if (trend === null || trend === undefined || trend === '') return null;

  if (typeof trend === 'number' && !Number.isNaN(trend)) {
    const isDown = trend < 0;
    const abs = Math.abs(trend);
    return {
      direction: isDown ? 'down' : 'up',
      isPositive: !isDown,
      display: `${abs}%`,
      label: '',
    };
  }

  if (typeof trend === 'string') {
    const trimmed = trend.trim();
    const isDown = trimmed.startsWith('-');
    return {
      direction: isDown ? 'down' : 'up',
      isPositive: !isDown,
      display: trimmed.replace(/^[+-]/, ''),
      label: '',
    };
  }

  if (typeof trend === 'object') {
    const rawValue = trend.value ?? trend.percentage ?? 0;
    const numeric = Number(rawValue);
    const direction =
      trend.direction || (numeric < 0 ? 'down' : 'up');
    const isPositive =
      typeof trend.isPositive === 'boolean'
        ? trend.isPositive
        : direction === 'up';
    const display =
      typeof rawValue === 'string' && rawValue.includes('%')
        ? rawValue.replace(/^[+-]/, '')
        : `${Math.abs(numeric)}%`;

    return {
      direction,
      isPositive,
      display,
      label: trend.label || '',
    };
  }

  return null;
}

function renderIcon(icon) {
  if (!icon) return null;
  if (React.isValidElement(icon)) {
    return React.cloneElement(icon, {
      className: `w-6 h-6 ${icon.props.className || ''}`.trim(),
    });
  }
  const IconComp = icon;
  return <IconComp className="w-6 h-6" />;
}

const StatsCard = ({
  title,
  value,
  icon = null,
  trend = null,
  trendLabel = '',
  color = 'teal',
  subtitle = '',
  loading = false,
  onClick = null,
  className = '',
}) => {
  const colorTheme = COLOR_MAP[color] || COLOR_MAP.teal;
  const parsedTrend = parseTrend(trend);
  const resolvedTrendLabel = trendLabel || parsedTrend?.label || '';

  return (
    <div
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      className={`bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm transition-all duration-200 ${
        colorTheme.accent
      } ${
        onClick
          ? 'cursor-pointer hover:shadow-md focus:outline-none focus:ring-2 focus:ring-teal-500'
          : 'hover:shadow-md'
      } ${className}`}
    >
      <div className="flex items-start gap-4">
        {/* Left Icon */}
        {icon && (
          <div
            className={`w-12 h-12 rounded-xl border flex items-center justify-center flex-shrink-0 ${colorTheme.iconWrap}`}
          >
            {renderIcon(icon)}
          </div>
        )}

        {/* Right Content */}
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            {loading ? (
              <div className="h-8 w-24 bg-slate-200 rounded-lg animate-pulse" />
            ) : (
              <p className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 tabular-nums truncate">
                {value ?? '0'}
              </p>
            )}

            {parsedTrend && !loading && (
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold flex-shrink-0 ${
                  parsedTrend.isPositive
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-rose-50 text-rose-700'
                }`}
              >
                {parsedTrend.direction === 'down' ? (
                  <FiTrendingDown className="w-3.5 h-3.5" />
                ) : (
                  <FiTrendingUp className="w-3.5 h-3.5" />
                )}
                <span>{parsedTrend.display}</span>
              </span>
            )}
          </div>

          <p className="mt-1 text-sm font-medium text-slate-500 truncate">
            {title}
          </p>

          {(subtitle || resolvedTrendLabel) && (
            <p className="mt-1 text-xs text-slate-400 truncate">
              {subtitle || resolvedTrendLabel}
            </p>
          )}
        </div>
      </div>
    </div>
  );
};

export default StatsCard;
