export const DAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

export const SHORT_DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/**
 * Format 24-hour "HH:MM" time string into readable 12-hour format (e.g. "9:30 AM").
 */
export function formatTime12h(timeStr) {
  if (!timeStr || typeof timeStr !== 'string') return '';
  const [hourRaw, minuteRaw] = timeStr.trim().split(':');
  const hours = Number(hourRaw);
  const minutes = Number(minuteRaw);

  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return timeStr;

  const period = hours >= 12 ? 'PM' : 'AM';
  const displayHour = hours % 12 === 0 ? 12 : hours % 12;
  return `${displayHour}:${String(minutes).padStart(2, '0')} ${period}`;
}

/**
 * Format monetary amounts in INR cleanly.
 */
export function formatCurrency(amount) {
  const numeric = Number(amount);
  if (!Number.isFinite(numeric)) return '₹0';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(numeric);
}

/**
 * Alias for formatting consultation fees in INR cleanly.
 */
export function formatFee(amount) {
  return formatCurrency(amount);
}

/**
 * Format a date string or Date into a readable calendar date (e.g. "29 Nov 2026").
 */
export function formatDate(value, options = {}) {
  if (!value) return '—';
  const normalized =
    typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.trim())
      ? `${value.trim()}T00:00:00`
      : value;
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    ...options,
  });
}

/**
 * Format a date string or Date into a compact axis/chart label (e.g. "29 Nov").
 */
export function formatShortDate(value) {
  if (!value) return '';
  const normalized =
    typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.trim())
      ? `${value.trim()}T00:00:00`
      : value;
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) return String(value);
  return parsed.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
  });
}

/**
 * Format a Date object or date-like value as YYYY-MM-DD in local time.
 */
export function toInputDateString(date = new Date()) {
  const parsed = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(parsed.getTime())) return '';
  const y = parsed.getFullYear();
  const m = String(parsed.getMonth() + 1).padStart(2, '0');
  const d = String(parsed.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Return today's local calendar date formatted as YYYY-MM-DD.
 */
export function getTodayDateInput() {
  return toInputDateString(new Date());
}

/**
 * Shift a date by `deltaDays` days and return a YYYY-MM-DD string.
 */
export function shiftLocalDate(baseDate = new Date(), deltaDays = 0) {
  const parsed = baseDate instanceof Date ? new Date(baseDate) : new Date(baseDate);
  if (Number.isNaN(parsed.getTime())) return '';
  parsed.setDate(parsed.getDate() + deltaDays);
  return toInputDateString(parsed);
}

/**
 * Format doctor display name cleanly without duplicating "Dr." prefix.
 */
export function getDoctorName(doctor) {
  const rawName = doctor?.userId?.name || doctor?.name || 'Doctor';
  const trimmed = rawName.trim();
  if (/^dr\.?\s/i.test(trimmed)) {
    return trimmed;
  }
  return `Dr. ${trimmed}`;
}

/**
 * Compute up to 2 uppercase initials from a full name.
 */
export function getInitials(name) {
  if (!name || typeof name !== 'string') return 'MQ';
  const cleaned = name.replace(/^dr\.?\s+/i, '').trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'MQ';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/**
 * Extract a user-facing error message from Axios or backend ErrorResponse payloads.
 */
export function extractErrorMessage(err, fallback = 'Something went wrong. Please try again.') {
  if (!err) return fallback;
  const responseData = err?.response?.data || err?.data;
  const validationErrors = responseData?.errors || err?.errors;

  if (Array.isArray(validationErrors) && validationErrors.length > 0) {
    const first = validationErrors[0];
    if (typeof first === 'string') return first;
    if (first?.message || first?.msg) return first.message || first.msg;
  }

  if (typeof responseData?.message === 'string' && responseData.message.trim()) {
    return responseData.message;
  }

  if (typeof err?.message === 'string' && err.message.trim()) {
    if (err.message === 'Network Error') {
      return 'Unable to connect to MediQueue server. Please check your connection.';
    }
    return err.message;
  }

  return fallback;
}

/**
 * Export tabular rows into a browser-downloaded RFC-4180 CSV file.
 */
export function exportToCsv(filename, headers = [], rows = []) {
  const escapeCell = (cell) => {
    const raw = cell === null || cell === undefined ? '' : String(cell);
    const escaped = raw.replace(/"/g, '""');
    return /[",\n\r]/.test(escaped) ? `"${escaped}"` : escaped;
  };

  const lines = [
    headers.map(escapeCell).join(','),
    ...rows.map((row) => row.map(escapeCell).join(',')),
  ];

  const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename || 'export.csv');
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
