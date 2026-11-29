import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  AlertCircle,
  Calendar as CalendarIcon,
  CalendarOff,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Loader2,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';

import DashboardLayout from '../../components/DashboardLayout';
import { useAuth } from '../../context/AuthContext';
import {
  getSchedule,
  setSchedule,
  getExceptions,
  addException,
  deleteException,
} from '../../services/scheduleService';
import {
  DOCTOR_MENU_ITEMS,
  unwrapData,
  extractErrorMessage,
  getLocalTodayDate,
  formatTime12h,
  formatDisplayDate,
  resolveDoctorProfile,
} from './doctorUtils';

const ORDERED_WEEKDAYS = [
  { dayOfWeek: 1, name: 'Monday', short: 'Mon' },
  { dayOfWeek: 2, name: 'Tuesday', short: 'Tue' },
  { dayOfWeek: 3, name: 'Wednesday', short: 'Wed' },
  { dayOfWeek: 4, name: 'Thursday', short: 'Thu' },
  { dayOfWeek: 5, name: 'Friday', short: 'Fri' },
  { dayOfWeek: 6, name: 'Saturday', short: 'Sat' },
  { dayOfWeek: 0, name: 'Sunday', short: 'Sun' },
];

const CALENDAR_DAY_HEADERS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const TIME_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

function buildDefaultWeekRows() {
  return ORDERED_WEEKDAYS.map((day) => {
    const isSunday = day.dayOfWeek === 0;
    return {
      dayOfWeek: day.dayOfWeek,
      name: day.name,
      short: day.short,
      isAvailable: !isSunday,
      startTime: '09:00',
      endTime: '17:00',
      breakStart: isSunday ? '' : '13:00',
      breakEnd: isSunday ? '' : '14:00',
      maxAppointments: '',
    };
  });
}

function mergeServerSchedule(records = []) {
  const byDay = new Map();
  (Array.isArray(records) ? records : []).forEach((item) => {
    if (typeof item?.dayOfWeek === 'number') {
      byDay.set(item.dayOfWeek, item);
    }
  });

  return ORDERED_WEEKDAYS.map((day) => {
    const existing = byDay.get(day.dayOfWeek);
    const defaultAvailable = day.dayOfWeek !== 0;

    if (!existing) {
      return {
        dayOfWeek: day.dayOfWeek,
        name: day.name,
        short: day.short,
        isAvailable: byDay.size > 0 ? false : defaultAvailable,
        startTime: '09:00',
        endTime: '17:00',
        breakStart: '',
        breakEnd: '',
        maxAppointments: '',
      };
    }

    return {
      dayOfWeek: day.dayOfWeek,
      name: day.name,
      short: day.short,
      isAvailable: Boolean(existing.isAvailable),
      startTime: existing.startTime || '09:00',
      endTime: existing.endTime || '17:00',
      breakStart: existing.breakStart || '',
      breakEnd: existing.breakEnd || '',
      maxAppointments:
        existing.maxAppointments !== undefined && existing.maxAppointments !== null
          ? String(existing.maxAppointments)
          : '',
    };
  });
}

function toMinutes(timeStr) {
  if (!timeStr || typeof timeStr !== 'string') return null;
  const match = timeStr.trim().match(TIME_REGEX);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

function toExceptionDateKey(dateValue) {
  if (!dateValue) return '';
  if (typeof dateValue === 'string') {
    const prefixMatch = dateValue.trim().match(/^(\d{4}-\d{2}-\d{2})/);
    if (prefixMatch) return prefixMatch[1];
  }
  const parsed = new Date(dateValue);
  if (Number.isNaN(parsed.getTime())) return '';
  const y = parsed.getUTCFullYear();
  const m = String(parsed.getUTCMonth() + 1).padStart(2, '0');
  const d = String(parsed.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function estimateDayCapacity(row, slotDurationMinutes) {
  if (!row.isAvailable) return 0;
  const startMin = toMinutes(row.startTime);
  const endMin = toMinutes(row.endTime);
  if (startMin === null || endMin === null || startMin >= endMin) return 0;

  let workingMinutes = endMin - startMin;
  const bStart = toMinutes(row.breakStart);
  const bEnd = toMinutes(row.breakEnd);
  if (bStart !== null && bEnd !== null && bEnd > bStart && bStart >= startMin && bEnd <= endMin) {
    workingMinutes -= bEnd - bStart;
  }

  const slotCount = Math.max(0, Math.floor(workingMinutes / Math.max(5, slotDurationMinutes || 15)));
  const maxCap = Number(row.maxAppointments);
  if (row.maxAppointments !== '' && Number.isInteger(maxCap) && maxCap >= 1) {
    return Math.min(slotCount, maxCap);
  }
  return slotCount;
}

function validateWeekRow(row) {
  if (!row.isAvailable) {
    if (row.maxAppointments !== '') {
      const num = Number(row.maxAppointments);
      if (!Number.isInteger(num) || num < 1) {
        return 'Max appointments must be a whole number of at least 1.';
      }
    }
    return null;
  }

  const startMin = toMinutes(row.startTime);
  const endMin = toMinutes(row.endTime);

  if (startMin === null || endMin === null) {
    return 'Valid start and end times (HH:MM) are required.';
  }
  if (startMin >= endMin) {
    return 'End time must be later than start time.';
  }

  const hasBreakStart = Boolean(row.breakStart);
  const hasBreakEnd = Boolean(row.breakEnd);

  if (hasBreakStart !== hasBreakEnd) {
    return 'Provide both break start and break end, or clear both.';
  }

  if (hasBreakStart && hasBreakEnd) {
    const bStart = toMinutes(row.breakStart);
    const bEnd = toMinutes(row.breakEnd);
    if (bStart === null || bEnd === null) {
      return 'Break times must be valid HH:MM values.';
    }
    if (bStart >= bEnd) {
      return 'Break end must be later than break start.';
    }
    if (bStart < startMin || bEnd > endMin) {
      return 'Break window must stay within working hours.';
    }
  }

  if (row.maxAppointments !== '') {
    const maxCap = Number(row.maxAppointments);
    if (!Number.isInteger(maxCap) || maxCap < 1) {
      return 'Max appointments must be a whole number of at least 1.';
    }
  }

  return null;
}

function buildCalendarDays(year, monthIndex) {
  const firstDay = new Date(year, monthIndex, 1);
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  // Convert JS getDay() (0=Sun..6=Sat) to Monday-first offset (0=Mon..6=Sun)
  const startOffset = (firstDay.getDay() + 6) % 7;

  const cells = [];
  for (let i = 0; i < startOffset; i += 1) {
    cells.push(null);
  }

  for (let day = 1; day <= daysInMonth; day += 1) {
    const dateKey = `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const localDate = new Date(year, monthIndex, day);
    cells.push({
      day,
      dateKey,
      dayOfWeek: localDate.getDay(),
    });
  }

  while (cells.length % 7 !== 0) {
    cells.push(null);
  }

  return cells;
}

export default function DoctorSchedule() {
  const auth = useAuth();
  const authRef = useRef(auth);
  authRef.current = auth;
  const authKey = auth?.doctorProfile?._id || auth?.user?._id || '';
  const todayKey = useMemo(() => getLocalTodayDate(), []);

  const [doctorId, setDoctorId] = useState(null);
  const [slotDuration, setSlotDuration] = useState(15);
  const [weekRows, setWeekRows] = useState(buildDefaultWeekRows);
  const [savedWeekSnapshot, setSavedWeekSnapshot] = useState(buildDefaultWeekRows);
  const [exceptions, setExceptions] = useState([]);

  const [loading, setLoading] = useState(true);
  const [savingSchedule, setSavingSchedule] = useState(false);
  const [addingException, setAddingException] = useState(false);
  const [deletingExceptionId, setDeletingExceptionId] = useState(null);
  const [feedback, setFeedback] = useState(null);

  // Calendar view state
  const [calendarCursor, setCalendarCursor] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });
  const [selectedDateKey, setSelectedDateKey] = useState(todayKey);
  const [exceptionFilter, setExceptionFilter] = useState('upcoming'); // 'upcoming' | 'month' | 'all'

  // Add exception form state
  const [exceptionForm, setExceptionForm] = useState({
    exceptionDate: todayKey,
    type: 'leave', // 'leave' | 'special'
    reason: '',
    startTime: '10:00',
    endTime: '14:00',
    useCustomHours: true,
  });

  const loadScheduleData = useCallback(async () => {
    try {
      setLoading(true);
      const profile = await resolveDoctorProfile(authRef.current);
      const resolvedDoctorId = profile?._id || null;

      if (!resolvedDoctorId) {
        throw new Error('Unable to resolve doctor profile for schedule management.');
      }

      setDoctorId(resolvedDoctorId);
      if (typeof profile?.appointmentDuration === 'number') {
        setSlotDuration(profile.appointmentDuration);
      }

      const [scheduleRes, exceptionsRes] = await Promise.all([
        getSchedule(resolvedDoctorId),
        getExceptions(resolvedDoctorId),
      ]);

      const rawSchedule = scheduleRes?.data ?? scheduleRes;
      if (typeof rawSchedule?.appointmentDuration === 'number') {
        setSlotDuration(rawSchedule.appointmentDuration);
      }

      const mergedRows = mergeServerSchedule(unwrapData(scheduleRes));
      setWeekRows(mergedRows);
      setSavedWeekSnapshot(mergedRows);

      const excList = unwrapData(exceptionsRes);
      setExceptions(Array.isArray(excList) ? excList : []);
    } catch (err) {
      setFeedback({
        type: 'error',
        message: extractErrorMessage(err, 'Failed to load weekly schedule and exceptions.'),
      });
    } finally {
      setLoading(false);
    }
  }, [authKey]);

  useEffect(() => {
    loadScheduleData();
  }, [loadScheduleData]);

  const rowErrors = useMemo(() => {
    const map = {};
    weekRows.forEach((row) => {
      const err = validateWeekRow(row);
      if (err) map[row.dayOfWeek] = err;
    });
    return map;
  }, [weekRows]);

  const hasValidationErrors = Object.keys(rowErrors).length > 0;

  const hasUnsavedChanges = useMemo(
    () => JSON.stringify(weekRows) !== JSON.stringify(savedWeekSnapshot),
    [weekRows, savedWeekSnapshot]
  );

  const weeklySummary = useMemo(() => {
    let activeDays = 0;
    let totalSlots = 0;
    weekRows.forEach((row) => {
      if (row.isAvailable) {
        activeDays += 1;
        totalSlots += estimateDayCapacity(row, slotDuration);
      }
    });
    return { activeDays, totalSlots };
  }, [weekRows, slotDuration]);

  const weeklyAvailabilityByDayOfWeek = useMemo(() => {
    const map = new Map();
    weekRows.forEach((row) => {
      map.set(row.dayOfWeek, row);
    });
    return map;
  }, [weekRows]);

  const exceptionsByDate = useMemo(() => {
    const map = new Map();
    exceptions.forEach((exc) => {
      const key = toExceptionDateKey(exc.exceptionDate);
      if (key) map.set(key, exc);
    });
    return map;
  }, [exceptions]);

  const updateRowField = (dayOfWeek, patch) => {
    setWeekRows((prev) =>
      prev.map((row) => {
        if (row.dayOfWeek !== dayOfWeek) return row;
        const next = { ...row, ...patch };
        if (patch.isAvailable === true && (!next.startTime || !next.endTime)) {
          next.startTime = next.startTime || '09:00';
          next.endTime = next.endTime || '17:00';
        }
        return next;
      })
    );
  };

  const handleCopyMondayToWeekdays = () => {
    const monday = weekRows.find((r) => r.dayOfWeek === 1);
    if (!monday) return;

    setWeekRows((prev) =>
      prev.map((row) => {
        if (row.dayOfWeek >= 2 && row.dayOfWeek <= 5) {
          return {
            ...row,
            isAvailable: monday.isAvailable,
            startTime: monday.startTime,
            endTime: monday.endTime,
            breakStart: monday.breakStart,
            breakEnd: monday.breakEnd,
            maxAppointments: monday.maxAppointments,
          };
        }
        return row;
      })
    );
    setFeedback({
      type: 'success',
      message: 'Copied Monday schedule to Tuesday through Friday. Click Save Schedule to persist.',
    });
  };

  const handleResetSchedule = () => {
    setWeekRows(savedWeekSnapshot);
    setFeedback(null);
  };

  const handleSaveSchedule = async () => {
    if (!doctorId) return;

    if (hasValidationErrors) {
      setFeedback({
        type: 'error',
        message: 'Please resolve highlighted time or capacity errors before saving.',
      });
      return;
    }

    try {
      setSavingSchedule(true);
      setFeedback(null);

      const schedulesPayload = weekRows.map((row) => ({
        dayOfWeek: row.dayOfWeek,
        isAvailable: Boolean(row.isAvailable),
        startTime: row.startTime || '09:00',
        endTime: row.endTime || '17:00',
        breakStart: row.breakStart && row.breakEnd ? row.breakStart : null,
        breakEnd: row.breakStart && row.breakEnd ? row.breakEnd : null,
        maxAppointments:
          row.maxAppointments !== '' && Number.isInteger(Number(row.maxAppointments))
            ? Number(row.maxAppointments)
            : null,
      }));

      const res = await setSchedule(doctorId, { schedules: schedulesPayload });
      const updatedRecords = unwrapData(res);
      const merged = mergeServerSchedule(
        Array.isArray(updatedRecords) && updatedRecords.length > 0 ? updatedRecords : schedulesPayload
      );

      setWeekRows(merged);
      setSavedWeekSnapshot(merged);
      setFeedback({
        type: 'success',
        message: 'Weekly schedule saved successfully.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: extractErrorMessage(err, 'Could not save weekly schedule.'),
      });
    } finally {
      setSavingSchedule(false);
    }
  };

  const handleSelectCalendarDate = (dateKey) => {
    setSelectedDateKey(dateKey);
    setExceptionForm((prev) => ({
      ...prev,
      exceptionDate: dateKey,
    }));
  };

  const handleShiftMonth = (delta) => {
    setCalendarCursor((prev) => {
      const next = new Date(prev.year, prev.month + delta, 1);
      return { year: next.getFullYear(), month: next.getMonth() };
    });
  };

  const handleJumpToday = () => {
    const now = new Date();
    setCalendarCursor({ year: now.getFullYear(), month: now.getMonth() });
    handleSelectCalendarDate(todayKey);
  };

  const existingExceptionOnFormDate = exceptionsByDate.get(exceptionForm.exceptionDate);

  const handleAddException = async (e) => {
    e.preventDefault();
    if (!doctorId) return;

    if (!exceptionForm.exceptionDate) {
      setFeedback({ type: 'error', message: 'Please choose an exception date.' });
      return;
    }

    if (existingExceptionOnFormDate) {
      setFeedback({
        type: 'error',
        message: `An exception already exists for ${formatDisplayDate(exceptionForm.exceptionDate)}. Remove it first to replace.`,
      });
      return;
    }

    const isSpecialHours = exceptionForm.type === 'special';
    const payload = {
      exceptionDate: exceptionForm.exceptionDate,
      isAvailable: isSpecialHours,
      reason: exceptionForm.reason.trim() || (isSpecialHours ? 'Special Hours' : 'On Leave'),
    };

    if (isSpecialHours && exceptionForm.useCustomHours) {
      const startMin = toMinutes(exceptionForm.startTime);
      const endMin = toMinutes(exceptionForm.endTime);

      if (startMin === null || endMin === null || startMin >= endMin) {
        setFeedback({
          type: 'error',
          message: 'Special hours end time must be later than start time.',
        });
        return;
      }

      payload.startTime = exceptionForm.startTime;
      payload.endTime = exceptionForm.endTime;
    }

    try {
      setAddingException(true);
      setFeedback(null);

      const res = await addException(doctorId, payload);
      const created = unwrapData(res);

      if (created?._id) {
        setExceptions((prev) =>
          [...prev, created].sort((a, b) =>
            toExceptionDateKey(a.exceptionDate).localeCompare(toExceptionDateKey(b.exceptionDate))
          )
        );
      } else {
        const refreshed = await getExceptions(doctorId);
        const list = unwrapData(refreshed);
        setExceptions(Array.isArray(list) ? list : []);
      }

      setExceptionForm((prev) => ({
        ...prev,
        reason: '',
      }));

      const [yearStr, monthStr] = exceptionForm.exceptionDate.split('-');
      if (yearStr && monthStr) {
        setCalendarCursor({ year: Number(yearStr), month: Number(monthStr) - 1 });
      }
      setSelectedDateKey(exceptionForm.exceptionDate);

      setFeedback({
        type: 'success',
        message: `${isSpecialHours ? 'Special hours' : 'Leave day'} added for ${formatDisplayDate(
          exceptionForm.exceptionDate
        )}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: extractErrorMessage(err, 'Failed to add schedule exception.'),
      });
    } finally {
      setAddingException(false);
    }
  };

  const handleDeleteException = async (exceptionId) => {
    if (!doctorId || !exceptionId) return;

    try {
      setDeletingExceptionId(exceptionId);
      setFeedback(null);
      await deleteException(doctorId, exceptionId);
      setExceptions((prev) => prev.filter((item) => item._id !== exceptionId));
      setFeedback({
        type: 'success',
        message: 'Schedule exception removed.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: extractErrorMessage(err, 'Could not remove schedule exception.'),
      });
    } finally {
      setDeletingExceptionId(null);
    }
  };

  const calendarDays = useMemo(
    () => buildCalendarDays(calendarCursor.year, calendarCursor.month),
    [calendarCursor]
  );

  const monthTitle = useMemo(() => {
    return new Date(calendarCursor.year, calendarCursor.month, 1).toLocaleDateString([], {
      month: 'long',
      year: 'numeric',
    });
  }, [calendarCursor]);

  const monthPrefix = useMemo(
    () => `${calendarCursor.year}-${String(calendarCursor.month + 1).padStart(2, '0')}`,
    [calendarCursor]
  );

  const filteredExceptions = useMemo(() => {
    return [...exceptions]
      .filter((exc) => {
        const key = toExceptionDateKey(exc.exceptionDate);
        if (exceptionFilter === 'upcoming') return key >= todayKey;
        if (exceptionFilter === 'month') return key.startsWith(monthPrefix);
        return true;
      })
      .sort((a, b) =>
        toExceptionDateKey(a.exceptionDate).localeCompare(toExceptionDateKey(b.exceptionDate))
      );
  }, [exceptions, exceptionFilter, todayKey, monthPrefix]);

  const selectedDateException = exceptionsByDate.get(selectedDateKey) || null;

  return (
    <DashboardLayout title="Schedule Management" menuItems={DOCTOR_MENU_ITEMS}>
      <div className="space-y-6">
        {/* Header Bar */}
        <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                Availability &amp; Clinic Schedule
              </h1>
              {hasUnsavedChanges && (
                <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700">
                  Unsaved changes
                </span>
              )}
            </div>
            <p className="mt-1 text-sm text-slate-500">
              Configure your recurring weekly consultation hours, breaks, daily limits, and date exceptions.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-600">
              <span className="font-semibold text-slate-900">{weeklySummary.activeDays}</span> active days
              <span className="mx-1.5 text-slate-300">|</span>
              <span className="font-semibold text-slate-900">{weeklySummary.totalSlots}</span> est. weekly slots
              <span className="ml-1 text-slate-400">({slotDuration}m/visit)</span>
            </div>

            {hasUnsavedChanges && (
              <button
                type="button"
                onClick={handleResetSchedule}
                disabled={savingSchedule}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
              >
                <RotateCcw className="h-4 w-4" />
                Reset
              </button>
            )}

            <button
              type="button"
              onClick={handleSaveSchedule}
              disabled={loading || savingSchedule || hasValidationErrors}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {savingSchedule ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              {savingSchedule ? 'Saving Schedule...' : 'Save Schedule'}
            </button>
          </div>
        </div>

        {/* Feedback Banner */}
        {feedback && (
          <div
            className={`flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
              feedback.type === 'error'
                ? 'border-rose-200 bg-rose-50 text-rose-800'
                : 'border-emerald-200 bg-emerald-50 text-emerald-800'
            }`}
          >
            <div className="flex items-start gap-2.5">
              {feedback.type === 'error' ? (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              ) : (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              )}
              <span>{feedback.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="rounded-lg p-1 opacity-70 transition hover:bg-black/5 hover:opacity-100"
              aria-label="Dismiss notification"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Section 1: Weekly Schedule Table / Grid */}
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                <Clock className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-slate-900">Weekly Operating Hours</h2>
                <p className="text-xs text-slate-500">
                  Toggle working days and define shift hours, lunch breaks, and maximum appointment caps.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleCopyMondayToWeekdays}
              disabled={loading || savingSchedule}
              className="inline-flex items-center gap-1.5 self-start rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50 sm:self-auto"
            >
              <Copy className="h-3.5 w-3.5 text-slate-500" />
              Apply Monday to Tue–Fri
            </button>
          </div>

          {loading ? (
            <div className="space-y-3 p-5">
              {Array.from({ length: 7 }).map((_, idx) => (
                <div key={idx} className="h-14 animate-pulse rounded-xl bg-slate-100" />
              ))}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-100 text-left">
                <thead className="bg-slate-50/80 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-5 py-3.5">Day</th>
                    <th className="px-4 py-3.5">Status</th>
                    <th className="px-4 py-3.5">Start Time</th>
                    <th className="px-4 py-3.5">End Time</th>
                    <th className="px-4 py-3.5">Break Start</th>
                    <th className="px-4 py-3.5">Break End</th>
                    <th className="px-4 py-3.5">Max Appointments</th>
                    <th className="px-5 py-3.5 text-right">Est. Slots</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {weekRows.map((row) => {
                    const rowError = rowErrors[row.dayOfWeek];
                    const estSlots = estimateDayCapacity(row, slotDuration);
                    const hasBreak = Boolean(row.breakStart || row.breakEnd);

                    return (
                      <tr
                        key={row.dayOfWeek}
                        className={`transition-colors ${
                          row.isAvailable ? 'bg-white hover:bg-slate-50/70' : 'bg-slate-50/50 text-slate-400'
                        }`}
                      >
                        <td className="px-5 py-3.5 align-top">
                          <div className="font-semibold text-slate-900">{row.name}</div>
                          {rowError && (
                            <p className="mt-1 max-w-[200px] text-xs font-medium text-rose-600">
                              {rowError}
                            </p>
                          )}
                        </td>

                        <td className="px-4 py-3.5 align-top">
                          <button
                            type="button"
                            role="switch"
                            aria-checked={row.isAvailable}
                            aria-label={`Toggle ${row.name} availability`}
                            onClick={() =>
                              updateRowField(row.dayOfWeek, { isAvailable: !row.isAvailable })
                            }
                            className={`inline-flex items-center gap-2 rounded-full px-2.5 py-1 text-xs font-semibold transition ${
                              row.isAvailable
                                ? 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200'
                                : 'bg-slate-100 text-slate-600 ring-1 ring-inset ring-slate-200'
                            }`}
                          >
                            <span
                              className={`relative inline-flex h-4 w-7 items-center rounded-full transition-colors ${
                                row.isAvailable ? 'bg-emerald-500' : 'bg-slate-300'
                              }`}
                            >
                              <span
                                className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${
                                  row.isAvailable ? 'translate-x-3.5' : 'translate-x-0.5'
                                }`}
                              />
                            </span>
                            {row.isAvailable ? 'Available' : 'Day Off'}
                          </button>
                        </td>

                        <td className="px-4 py-3 align-top">
                          <input
                            type="time"
                            value={row.startTime}
                            disabled={!row.isAvailable}
                            onChange={(e) =>
                              updateRowField(row.dayOfWeek, { startTime: e.target.value })
                            }
                            className="w-32 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-800 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
                          />
                        </td>

                        <td className="px-4 py-3 align-top">
                          <input
                            type="time"
                            value={row.endTime}
                            disabled={!row.isAvailable}
                            onChange={(e) =>
                              updateRowField(row.dayOfWeek, { endTime: e.target.value })
                            }
                            className="w-32 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-800 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
                          />
                        </td>

                        <td className="px-4 py-3 align-top">
                          <input
                            type="time"
                            value={row.breakStart}
                            disabled={!row.isAvailable}
                            onChange={(e) =>
                              updateRowField(row.dayOfWeek, { breakStart: e.target.value })
                            }
                            className="w-32 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-800 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
                          />
                        </td>

                        <td className="px-4 py-3 align-top">
                          <div className="flex items-center gap-1.5">
                            <input
                              type="time"
                              value={row.breakEnd}
                              disabled={!row.isAvailable}
                              onChange={(e) =>
                                updateRowField(row.dayOfWeek, { breakEnd: e.target.value })
                              }
                              className="w-32 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-800 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
                            />
                            {row.isAvailable && hasBreak && (
                              <button
                                type="button"
                                title="Clear break window"
                                onClick={() =>
                                  updateRowField(row.dayOfWeek, { breakStart: '', breakEnd: '' })
                                }
                                className="rounded-md p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </td>

                        <td className="px-4 py-3 align-top">
                          <input
                            type="number"
                            min="1"
                            step="1"
                            placeholder="No cap"
                            value={row.maxAppointments}
                            disabled={!row.isAvailable}
                            onChange={(e) =>
                              updateRowField(row.dayOfWeek, { maxAppointments: e.target.value })
                            }
                            className="w-28 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
                          />
                        </td>

                        <td className="px-5 py-3.5 text-right align-top">
                          {row.isAvailable ? (
                            <span className="inline-flex items-center rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700">
                              {estSlots} {estSlots === 1 ? 'slot' : 'slots'}
                            </span>
                          ) : (
                            <span className="text-xs font-medium text-slate-400">Closed</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Section 2: Schedule Exceptions & Calendar View */}
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          {/* Calendar View of Exceptions */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm xl:col-span-7">
            <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                  <CalendarIcon className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Exceptions Calendar View
                  </h2>
                  <p className="text-xs text-slate-500">
                    Click any calendar date to pre-fill an exception or inspect scheduled overrides.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleShiftMonth(-1)}
                  className="rounded-lg border border-slate-200 p-2 text-slate-600 transition hover:bg-slate-50"
                  aria-label="Previous month"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="min-w-[140px] text-center text-sm font-semibold text-slate-900">
                  {monthTitle}
                </span>
                <button
                  type="button"
                  onClick={() => handleShiftMonth(1)}
                  className="rounded-lg border border-slate-200 p-2 text-slate-600 transition hover:bg-slate-50"
                  aria-label="Next month"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={handleJumpToday}
                  className="ml-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                >
                  Today
                </button>
              </div>
            </div>

            {/* Calendar Legend */}
            <div className="mt-4 flex flex-wrap items-center gap-4 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
                Leave / Day Off
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-indigo-500" />
                Special Hours
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
                Weekly Off Day
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full ring-2 ring-blue-500" />
                Selected / Today
              </span>
            </div>

            {/* Day Headers */}
            <div className="mt-4 grid grid-cols-7 gap-1.5 text-center text-xs font-semibold uppercase tracking-wide text-slate-400">
              {CALENDAR_DAY_HEADERS.map((hdr) => (
                <div key={hdr} className="py-1.5">
                  {hdr}
                </div>
              ))}
            </div>

            {/* Calendar Grid */}
            <div className="mt-1 grid grid-cols-7 gap-1.5">
              {calendarDays.map((cell, idx) => {
                if (!cell) {
                  return <div key={`empty-${idx}`} className="h-20 rounded-xl bg-slate-50/40" />;
                }

                const exc = exceptionsByDate.get(cell.dateKey);
                const weeklyRule = weeklyAvailabilityByDayOfWeek.get(cell.dayOfWeek);
                const isRegularOff = weeklyRule ? !weeklyRule.isAvailable : false;
                const isToday = cell.dateKey === todayKey;
                const isSelected = cell.dateKey === selectedDateKey;

                let cellStyle =
                  'border-slate-200 bg-white text-slate-800 hover:border-blue-300 hover:bg-blue-50/30';
                if (exc) {
                  cellStyle = exc.isAvailable
                    ? 'border-indigo-200 bg-indigo-50/70 text-indigo-950 hover:border-indigo-300'
                    : 'border-rose-200 bg-rose-50/80 text-rose-950 hover:border-rose-300';
                } else if (isRegularOff) {
                  cellStyle = 'border-slate-100 bg-slate-50 text-slate-400 hover:border-slate-300';
                }

                return (
                  <button
                    key={cell.dateKey}
                    type="button"
                    onClick={() => handleSelectCalendarDate(cell.dateKey)}
                    className={`flex h-20 flex-col justify-between rounded-xl border p-2 text-left transition ${cellStyle} ${
                      isSelected ? 'ring-2 ring-blue-500 ring-offset-1' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${
                          isToday ? 'bg-blue-600 text-white' : ''
                        }`}
                      >
                        {cell.day}
                      </span>
                      {exc && (
                        <span
                          className={`h-2 w-2 rounded-full ${
                            exc.isAvailable ? 'bg-indigo-500' : 'bg-rose-500'
                          }`}
                        />
                      )}
                    </div>

                    <div className="min-w-0">
                      {exc ? (
                        <>
                          <p
                            className={`truncate text-[11px] font-semibold ${
                              exc.isAvailable ? 'text-indigo-700' : 'text-rose-700'
                            }`}
                          >
                            {exc.isAvailable ? 'Special' : 'Leave'}
                          </p>
                          <p className="truncate text-[10px] opacity-80">
                            {exc.isAvailable && exc.startTime && exc.endTime
                              ? `${exc.startTime}-${exc.endTime}`
                              : exc.reason || (exc.isAvailable ? 'Special Hours' : 'On Leave')}
                          </p>
                        </>
                      ) : isRegularOff ? (
                        <p className="truncate text-[10px] font-medium text-slate-400">Off day</p>
                      ) : null}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Selected Date Quick Summary */}
            <div className="mt-4 flex flex-col gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                  Selected Date
                </p>
                <p className="text-sm font-semibold text-slate-900">
                  {formatDisplayDate(selectedDateKey)}
                </p>
                {selectedDateException ? (
                  <p className="mt-0.5 text-xs text-slate-600">
                    {selectedDateException.isAvailable ? 'Special Hours' : 'On Leave'}
                    {selectedDateException.isAvailable &&
                    selectedDateException.startTime &&
                    selectedDateException.endTime
                      ? ` (${formatTime12h(selectedDateException.startTime)} – ${formatTime12h(
                          selectedDateException.endTime
                        )})`
                      : ''}
                    {selectedDateException.reason ? ` — ${selectedDateException.reason}` : ''}
                  </p>
                ) : (
                  <p className="mt-0.5 text-xs text-slate-500">
                    Follows recurring weekly schedule for this weekday.
                  </p>
                )}
              </div>

              {selectedDateException && (
                <button
                  type="button"
                  onClick={() => handleDeleteException(selectedDateException._id)}
                  disabled={deletingExceptionId === selectedDateException._id}
                  className="inline-flex items-center gap-1.5 self-start rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-50 disabled:opacity-50 sm:self-auto"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove Exception
                </button>
              )}
            </div>
          </section>

          {/* Add Exception Form + Exceptions List */}
          <div className="space-y-6 xl:col-span-5">
            {/* Add Exception Form */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center gap-2.5 border-b border-slate-100 pb-4">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
                  <CalendarOff className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-slate-900">Add Schedule Exception</h2>
                  <p className="text-xs text-slate-500">
                    Mark a leave day off or override hours for a specific date.
                  </p>
                </div>
              </div>

              <form onSubmit={handleAddException} className="mt-4 space-y-4">
                {/* Exception Type Selector */}
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setExceptionForm((prev) => ({ ...prev, type: 'leave' }))}
                    className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-semibold transition ${
                      exceptionForm.type === 'leave'
                        ? 'border-rose-500 bg-rose-50 text-rose-700 ring-1 ring-rose-500'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <CalendarOff className="h-4 w-4" />
                    Leave / Day Off
                  </button>

                  <button
                    type="button"
                    onClick={() => setExceptionForm((prev) => ({ ...prev, type: 'special' }))}
                    className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-semibold transition ${
                      exceptionForm.type === 'special'
                        ? 'border-indigo-500 bg-indigo-50 text-indigo-700 ring-1 ring-indigo-500'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Sparkles className="h-4 w-4" />
                    Special Hours
                  </button>
                </div>

                {/* Date Picker */}
                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Exception Date
                  </label>
                  <input
                    type="date"
                    required
                    value={exceptionForm.exceptionDate}
                    onChange={(e) => {
                      const val = e.target.value;
                      setExceptionForm((prev) => ({ ...prev, exceptionDate: val }));
                      if (val) setSelectedDateKey(val);
                    }}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                  {existingExceptionOnFormDate && (
                    <p className="mt-1.5 text-xs font-medium text-amber-700">
                      This date already has an exception ({existingExceptionOnFormDate.isAvailable ? 'Special Hours' : 'On Leave'}). Remove it below before adding a new one.
                    </p>
                  )}
                </div>

                {/* Special Hours Controls */}
                {exceptionForm.type === 'special' && (
                  <div className="space-y-3 rounded-xl border border-indigo-100 bg-indigo-50/40 p-3.5">
                    <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-indigo-950">
                      <input
                        type="checkbox"
                        checked={exceptionForm.useCustomHours}
                        onChange={(e) =>
                          setExceptionForm((prev) => ({
                            ...prev,
                            useCustomHours: e.target.checked,
                          }))
                        }
                        className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                      />
                      Specify custom working hours for this date
                    </label>

                    {exceptionForm.useCustomHours && (
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="mb-1 block text-xs font-medium text-slate-600">
                            Start Time
                          </label>
                          <input
                            type="time"
                            value={exceptionForm.startTime}
                            onChange={(e) =>
                              setExceptionForm((prev) => ({ ...prev, startTime: e.target.value }))
                            }
                            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-800 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-medium text-slate-600">
                            End Time
                          </label>
                          <input
                            type="time"
                            value={exceptionForm.endTime}
                            onChange={(e) =>
                              setExceptionForm((prev) => ({ ...prev, endTime: e.target.value }))
                            }
                            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-800 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Reason */}
                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Reason / Note (optional)
                  </label>
                  <input
                    type="text"
                    maxLength={250}
                    value={exceptionForm.reason}
                    onChange={(e) =>
                      setExceptionForm((prev) => ({ ...prev, reason: e.target.value }))
                    }
                    placeholder={
                      exceptionForm.type === 'special'
                        ? 'e.g., Half-day morning OPD or extra weekend clinic'
                        : 'e.g., Medical conference or personal leave'
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading || addingException || Boolean(existingExceptionOnFormDate)}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {addingException ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Plus className="h-4 w-4" />
                  )}
                  {addingException
                    ? 'Adding Exception...'
                    : exceptionForm.type === 'special'
                    ? 'Add Special Hours'
                    : 'Add Leave Date'}
                </button>
              </form>
            </section>

            {/* Configured Exceptions List */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <h3 className="text-base font-semibold text-slate-900">
                  Scheduled Exceptions ({filteredExceptions.length})
                </h3>

                <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs font-medium">
                  {[
                    { id: 'upcoming', label: 'Upcoming' },
                    { id: 'month', label: 'This Month' },
                    { id: 'all', label: 'All' },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setExceptionFilter(tab.id)}
                      className={`rounded-md px-2.5 py-1 transition ${
                        exceptionFilter === tab.id
                          ? 'bg-white font-semibold text-slate-900 shadow-sm'
                          : 'text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {loading ? (
                <div className="mt-4 space-y-2.5">
                  <div className="h-16 animate-pulse rounded-xl bg-slate-100" />
                  <div className="h-16 animate-pulse rounded-xl bg-slate-100" />
                </div>
              ) : filteredExceptions.length === 0 ? (
                <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/50 p-6 text-center">
                  <p className="text-sm font-medium text-slate-600">
                    No exceptions found for this view.
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    Add leave dates or special working hours using the form above.
                  </p>
                </div>
              ) : (
                <ul className="mt-4 max-h-80 space-y-2.5 overflow-y-auto pr-1">
                  {filteredExceptions.map((exc) => {
                    const key = toExceptionDateKey(exc.exceptionDate);
                    const isDeleting = deletingExceptionId === exc._id;

                    return (
                      <li
                        key={exc._id}
                        className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/50 p-3 transition hover:border-slate-300 hover:bg-white"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            if (!key) return;
                            const [y, m] = key.split('-');
                            if (y && m) setCalendarCursor({ year: Number(y), month: Number(m) - 1 });
                            handleSelectCalendarDate(key);
                          }}
                          className="min-w-0 flex-1 text-left"
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold text-slate-900">
                              {formatDisplayDate(key)}
                            </span>
                            <span
                              className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                                exc.isAvailable
                                  ? 'border-indigo-200 bg-indigo-50 text-indigo-700'
                                  : 'border-rose-200 bg-rose-50 text-rose-700'
                              }`}
                            >
                              {exc.isAvailable ? 'Special Hours' : 'On Leave'}
                            </span>
                          </div>

                          <p className="mt-1 truncate text-xs text-slate-600">
                            {exc.reason || (exc.isAvailable ? 'Special Hours' : 'On Leave')}
                          </p>

                          {exc.isAvailable && exc.startTime && exc.endTime && (
                            <p className="mt-0.5 text-xs font-medium text-indigo-600">
                              {formatTime12h(exc.startTime)} – {formatTime12h(exc.endTime)}
                            </p>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDeleteException(exc._id)}
                          disabled={isDeleting}
                          className="shrink-0 rounded-lg p-2 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                          title="Delete exception"
                          aria-label={`Delete exception on ${formatDisplayDate(key)}`}
                        >
                          {isDeleting ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Trash2 className="h-4 w-4" />
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
