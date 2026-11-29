import React, { forwardRef, useId } from 'react';
import { FiAlertCircle, FiCalendar, FiX } from 'react-icons/fi';

function getTodayString() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function toDateInputString(input) {
  if (!input) return '';
  if (typeof input === 'string') {
    const trimmed = input.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      return trimmed;
    }
    const isoPrefix = trimmed.match(/^(\d{4}-\d{2}-\d{2})T/);
    if (isoPrefix) {
      return isoPrefix[1];
    }
  }
  const parsed = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(parsed.getTime())) return '';
  const year = parsed.getUTCFullYear();
  const month = String(parsed.getUTCMonth() + 1).padStart(2, '0');
  const day = String(parsed.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatReadableDate(dateStr) {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return '';
  const [y, m, d] = dateStr.split('-').map(Number);
  const utcDate = new Date(Date.UTC(y, m - 1, d));
  if (Number.isNaN(utcDate.getTime())) return '';
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(utcDate);
}

const DatePicker = forwardRef(
  (
    {
      label = '',
      name,
      id,
      value = '',
      onChange,
      onBlur,
      min,
      minDate,
      max,
      maxDate,
      disablePast = false,
      error = '',
      helperText = '',
      required = false,
      disabled = false,
      showFormatted = true,
      showTodayButton = false,
      className = '',
      inputClassName = '',
      ...rest
    },
    ref
  ) => {
    const generatedId = useId();
    const inputId = id || name || generatedId;
    const errorId = `${inputId}-error`;
    const helperId = `${inputId}-helper`;

    const normalizedValue = toDateInputString(value);
    const resolvedMin =
      toDateInputString(minDate ?? min) || (disablePast ? getTodayString() : '');
    const resolvedMax = toDateInputString(maxDate ?? max);
    const formattedLabel = showFormatted ? formatReadableDate(normalizedValue) : '';
    const hasError = Boolean(error);

    const emitChange = (nextDateStr) => {
      if (!onChange) return;
      // Support both event-style handlers and direct value callbacks cleanly
      onChange({
        target: { name: name || inputId, value: nextDateStr },
        currentTarget: { name: name || inputId, value: nextDateStr },
      });
    };

    return (
      <div className={`w-full ${className}`}>
        {(label || showTodayButton) && (
          <div className="flex items-center justify-between gap-2 mb-1.5">
            {label ? (
              <label
                htmlFor={inputId}
                className="block text-sm font-medium text-slate-700"
              >
                {label}
                {required && (
                  <span className="text-rose-500 ml-1" aria-hidden="true">
                    *
                  </span>
                )}
              </label>
            ) : (
              <span />
            )}

            {showTodayButton && !disabled && (
              <button
                type="button"
                onClick={() => emitChange(getTodayString())}
                className="text-xs font-semibold text-teal-600 hover:text-teal-700 focus:outline-none focus:underline"
              >
                Today
              </button>
            )}
          </div>
        )}

        <div className="relative">
          <span
            className={`pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 ${
              hasError ? 'text-rose-400' : 'text-slate-400'
            }`}
          >
            <FiCalendar className="w-4 h-4" />
          </span>

          <input
            ref={ref}
            id={inputId}
            name={name}
            type="date"
            value={normalizedValue}
            onChange={onChange}
            onBlur={onBlur}
            min={resolvedMin || undefined}
            max={resolvedMax || undefined}
            required={required}
            disabled={disabled}
            aria-invalid={hasError}
            aria-describedby={
              hasError ? errorId : helperText ? helperId : undefined
            }
            className={`w-full pl-10 py-2.5 text-sm text-slate-900 bg-white border rounded-xl shadow-sm transition-all duration-150 focus:outline-none focus:ring-2 ${
              !required && normalizedValue && !disabled ? 'pr-9' : 'pr-3.5'
            } ${
              hasError
                ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/20'
                : 'border-slate-200 hover:border-slate-300 focus:border-teal-500 focus:ring-teal-500/20'
            } disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed ${inputClassName}`}
            {...rest}
          />

          {!required && normalizedValue && !disabled && (
            <button
              type="button"
              onClick={() => emitChange('')}
              aria-label="Clear selected date"
              className="absolute inset-y-0 right-8 flex items-center px-1.5 text-slate-400 hover:text-slate-600 focus:outline-none"
            >
              <FiX className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="mt-1.5 flex items-center justify-between gap-2">
          <div className="min-w-0">
            {hasError ? (
              <p
                id={errorId}
                role="alert"
                className="flex items-center gap-1.5 text-xs font-medium text-rose-600"
              >
                <FiAlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
                <span>{error}</span>
              </p>
            ) : (
              helperText && (
                <p id={helperId} className="text-xs text-slate-500">
                  {helperText}
                </p>
              )
            )}
          </div>

          {formattedLabel && !hasError && (
            <span className="text-xs font-medium text-teal-700 bg-teal-50 px-2 py-0.5 rounded-md flex-shrink-0">
              {formattedLabel}
            </span>
          )}
        </div>
      </div>
    );
  }
);

DatePicker.displayName = 'DatePicker';

export default DatePicker;
