const crypto = require('crypto');

/**
 * Convert an "HH:MM" string into total minutes from midnight.
 * Returns null if the input format is invalid.
 */
function timeToMinutes(timeStr) {
  if (typeof timeStr !== 'string') return null;

  const match = timeStr.trim().match(/^(\d{1,2}):([0-5]\d)$/);
  if (!match) return null;

  const hours = Number(match[1]);
  const minutes = Number(match[2]);

  if (hours < 0 || hours > 23) return null;
  return hours * 60 + minutes;
}

/**
 * Convert total minutes from midnight back into zero-padded "HH:MM" string.
 */
function minutesToTime(totalMinutes) {
  const hrs = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}

/**
 * Generate appointment time slots between startTime and endTime,
 * automatically skipping slots that overlap an optional break window.
 *
 * @param {string} startTime - e.g. "10:00"
 * @param {string} endTime - e.g. "14:00"
 * @param {number} duration - slot length in minutes (e.g. 15)
 * @param {string|null} [breakStart] - optional break start "HH:MM"
 * @param {string|null} [breakEnd] - optional break end "HH:MM"
 * @returns {Array<{ start: string, end: string }>}
 */
function generateSlots(startTime, endTime, duration, breakStart = null, breakEnd = null) {
  const startMin = timeToMinutes(startTime);
  const endMin = timeToMinutes(endTime);
  const slotDuration = Number(duration);

  if (
    startMin === null ||
    endMin === null ||
    !Number.isFinite(slotDuration) ||
    slotDuration <= 0 ||
    startMin >= endMin
  ) {
    return [];
  }

  const breakStartMin = breakStart ? timeToMinutes(breakStart) : null;
  const breakEndMin = breakEnd ? timeToMinutes(breakEnd) : null;
  const hasValidBreak =
    breakStartMin !== null &&
    breakEndMin !== null &&
    breakStartMin < breakEndMin;

  const slots = [];
  let cursor = startMin;

  while (cursor + slotDuration <= endMin) {
    const slotEnd = cursor + slotDuration;

    if (hasValidBreak && cursor < breakEndMin && slotEnd > breakStartMin) {
      // Skip past the break window and resume right after breakEnd
      cursor = Math.max(slotEnd, breakEndMin);
      continue;
    }

    slots.push({
      start: minutesToTime(cursor),
      end: minutesToTime(slotEnd),
    });

    cursor = slotEnd;
  }

  return slots;
}

/**
 * Format a Date object or date-like input into YYYY-MM-DD.
 */
const formatDate = (date = new Date()) => {
  if (typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date.trim())) {
    return date.trim();
  }

  const parsed = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error('Invalid date provided to formatDate');
  }

  const year = parsed.getFullYear();
  const month = String(parsed.getMonth() + 1).padStart(2, '0');
  const day = String(parsed.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
};

/**
 * Get today's date at the clinic as YYYY-MM-DD.
 * Honors CLINIC_TIMEZONE if configured, otherwise uses local system time.
 */
const getClinicDate = () => {
  const tz = process.env.CLINIC_TIMEZONE;

  if (tz) {
    try {
      return new Intl.DateTimeFormat('en-CA', {
        timeZone: tz,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(new Date());
    } catch (err) {
      // Fallback to server local date if an invalid timezone string was set
      console.warn(`Invalid CLINIC_TIMEZONE '${tz}', falling back to system local date`);
    }
  }

  return formatDate(new Date());
};

/**
 * Generate a human-readable unique appointment reference like "MQ-20261129-7F3K".
 */
function generateAppointmentRef() {
  const datePart = getClinicDate().replace(/-/g, '');
  const charset = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // avoid ambiguous O/0/I/1
  const bytes = crypto.randomBytes(4);

  let randomSuffix = '';
  for (let i = 0; i < 4; i++) {
    randomSuffix += charset[bytes[i] % charset.length];
  }

  return `MQ-${datePart}-${randomSuffix}`;
}

/**
 * Wrap an async Express route handler so rejected promises are forwarded to errorHandler.
 */
const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

/**
 * Resolve the clinic's effective timezone string for MongoDB $dateToString
 * (either CLINIC_TIMEZONE if valid, or the server's local UTC offset e.g. '+05:30').
 */
function getClinicTimezone() {
  const tz = process.env.CLINIC_TIMEZONE;
  if (tz) {
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: tz });
      return tz;
    } catch (err) {
      // Fall through to local UTC offset
    }
  }

  const offsetMinutes = -new Date().getTimezoneOffset();
  const sign = offsetMinutes >= 0 ? '+' : '-';
  const absMinutes = Math.abs(offsetMinutes);
  const hrs = String(Math.floor(absMinutes / 60)).padStart(2, '0');
  const mins = String(absMinutes % 60).padStart(2, '0');
  return `${sign}${hrs}:${mins}`;
}

/**
 * Convert a wall-clock YYYY-MM-DD 00:00:00 in an IANA timezone to a UTC Date.
 */
function zonedMidnightToUtc(dateStr, timeZone) {
  const [year, month, day] = dateStr.split('-').map(Number);
  const targetAsUtc = Date.UTC(year, month - 1, day, 0, 0, 0, 0);

  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });

  const getWallUtcMs = (date) => {
    const parts = Object.fromEntries(
      formatter
        .formatToParts(date)
        .filter((p) => p.type !== 'literal')
        .map((p) => [p.type, Number(p.value)])
    );
    return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second, 0);
  };

  let utcGuess = targetAsUtc;
  for (let i = 0; i < 2; i++) {
    const wallMs = getWallUtcMs(new Date(utcGuess));
    const diff = wallMs - targetAsUtc;
    if (diff === 0) break;
    utcGuess -= diff;
  }

  return new Date(utcGuess);
}

/**
 * Shift a YYYY-MM-DD calendar string by deltaDays (positive or negative).
 */
function shiftDateString(dateStr, deltaDays) {
  const [year, month, day] = dateStr.split('-').map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day + deltaDays));
  const y = utc.getUTCFullYear();
  const m = String(utc.getUTCMonth() + 1).padStart(2, '0');
  const d = String(utc.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Return { start, end } Date bounds covering an entire clinic calendar day (YYYY-MM-DD).
 */
function getClinicDayBounds(dateStr = getClinicDate()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    throw new Error(`Invalid YYYY-MM-DD date string: '${dateStr}'`);
  }

  const tz = process.env.CLINIC_TIMEZONE;
  if (tz) {
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: tz });
      const start = zonedMidnightToUtc(dateStr, tz);
      const nextDayStart = zonedMidnightToUtc(shiftDateString(dateStr, 1), tz);
      return {
        start,
        end: new Date(nextDayStart.getTime() - 1),
      };
    } catch (err) {
      // Fallback to local time if CLINIC_TIMEZONE is invalid
    }
  }

  const [year, month, day] = dateStr.split('-').map(Number);
  return {
    start: new Date(year, month - 1, day, 0, 0, 0, 0),
    end: new Date(year, month - 1, day, 23, 59, 59, 999),
  };
}

/**
 * Return { start, end } Date bounds for the current clinic calendar month.
 */
function getClinicMonthBounds(todayStr = getClinicDate()) {
  const [year, month] = todayStr.split('-').map(Number);
  const firstDayStr = `${year}-${String(month).padStart(2, '0')}-01`;
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const lastDayStr = `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;

  return {
    start: getClinicDayBounds(firstDayStr).start,
    end: getClinicDayBounds(lastDayStr).end,
  };
}

/**
 * Return canonical UTC { start, end } Date bounds covering YYYY-MM-DD
 * (matching Appointment.appointmentDate UTC-midnight convention).
 */
function getUtcDayBounds(dateStr = getClinicDate()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    throw new Error(`Invalid YYYY-MM-DD date string: '${dateStr}'`);
  }

  const [year, month, day] = dateStr.split('-').map(Number);
  return {
    start: new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0)),
    end: new Date(Date.UTC(year, month - 1, day, 23, 59, 59, 999)),
  };
}

/**
 * Parse a query date boundary ('YYYY-MM-DD' or ISO date string) into a Date.
 * When utcDateOnly is true, date-only strings resolve to UTC day bounds.
 * Throws an error with statusCode 400 if the input cannot be parsed.
 */
function parseBoundaryDate(value, boundary = 'start', utcDateOnly = false) {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.trim())) {
    const bounds = utcDateOnly
      ? getUtcDayBounds(value.trim())
      : getClinicDayBounds(value.trim());
    return boundary === 'end' ? bounds.end : bounds.start;
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    const err = new Error(`Invalid date format: '${value}'`);
    err.statusCode = 400;
    throw err;
  }
  return parsed;
}

/**
 * Parse startDate/endDate query params into { start, end }.
 * When defaultDays is provided (e.g. 30 for reports), defaults missing bounds to that window.
 */
function parseDateRange(startDate, endDate, defaultDays = null, { utcDateOnly = false } = {}) {
  let start = startDate ? parseBoundaryDate(startDate, 'start', utcDateOnly) : null;
  let end = endDate ? parseBoundaryDate(endDate, 'end', utcDateOnly) : null;

  if (defaultDays !== null) {
    const todayStr = getClinicDate();
    const boundsFn = utcDateOnly ? getUtcDayBounds : getClinicDayBounds;
    if (!end) {
      end = boundsFn(todayStr).end;
    }
    if (!start) {
      const baseEndStr = endDate && /^\d{4}-\d{2}-\d{2}$/.test(endDate.trim())
        ? endDate.trim()
        : todayStr;
      start = boundsFn(shiftDateString(baseEndStr, -(defaultDays - 1))).start;
    }
  }

  if (start && end && start > end) {
    const err = new Error('startDate cannot be after endDate');
    err.statusCode = 400;
    throw err;
  }

  return { start, end };
}

/**
 * Parse page/limit query params safely with sensible bounds.
 */
function getPagination(query = {}, defaultLimit = 10, maxLimit = 100) {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const rawLimit = parseInt(query.limit, 10);
  const limit = Math.min(maxLimit, Math.max(1, Number.isFinite(rawLimit) && rawLimit > 0 ? rawLimit : defaultLimit));
  const skip = (page - 1) * limit;

  return { page, limit, skip };
}

/**
 * Build standard pagination metadata for list responses.
 */
function buildPaginationMeta(total, page, limit) {
  return {
    total,
    page,
    limit,
    pages: Math.ceil(total / limit),
  };
}

module.exports = {
  generateSlots,
  formatDate,
  getClinicDate,
  generateAppointmentRef,
  asyncHandler,
  getClinicTimezone,
  shiftDateString,
  getClinicDayBounds,
  getUtcDayBounds,
  getClinicMonthBounds,
  parseDateRange,
  getPagination,
  buildPaginationMeta,
};
