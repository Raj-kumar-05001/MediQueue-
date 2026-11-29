import {
  LayoutDashboard,
  CalendarDays,
  ListOrdered,
  Clock,
  UserCircle,
} from 'lucide-react';
import { getDoctorProfile } from '../../services/doctorService';

/**
 * Sidebar menu configuration passed to DashboardLayout across all doctor pages.
 */
export const DOCTOR_MENU_ITEMS = [
  {
    label: 'Dashboard',
    name: 'Dashboard',
    path: '/doctor/dashboard',
    to: '/doctor/dashboard',
    icon: LayoutDashboard,
  },
  {
    label: 'Appointments',
    name: 'Appointments',
    path: '/doctor/appointments',
    to: '/doctor/appointments',
    icon: CalendarDays,
  },
  {
    label: 'Queue',
    name: 'Queue',
    path: '/doctor/queue',
    to: '/doctor/queue',
    icon: ListOrdered,
  },
  {
    label: 'Schedule',
    name: 'Schedule',
    path: '/doctor/schedule',
    to: '/doctor/schedule',
    icon: Clock,
  },
  {
    label: 'Profile',
    name: 'Profile',
    path: '/doctor/profile',
    to: '/doctor/profile',
    icon: UserCircle,
  },
];

const STATUS_BADGE_MAP = {
  pending: {
    label: 'Pending',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
    dotClass: 'bg-slate-400',
  },
  confirmed: {
    label: 'Confirmed',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
    dotClass: 'bg-blue-500',
  },
  'checked-in': {
    label: 'Checked In',
    badgeClass: 'bg-cyan-50 text-cyan-700 border-cyan-200',
    dotClass: 'bg-cyan-500',
  },
  'in-queue': {
    label: 'In Queue',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    dotClass: 'bg-indigo-500',
  },
  waiting: {
    label: 'Waiting',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
    dotClass: 'bg-amber-500',
  },
  called: {
    label: 'Called',
    badgeClass: 'bg-violet-50 text-violet-700 border-violet-200',
    dotClass: 'bg-violet-500',
  },
  'in-progress': {
    label: 'In Consultation',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dotClass: 'bg-emerald-500',
  },
  completed: {
    label: 'Completed',
    badgeClass: 'bg-teal-50 text-teal-700 border-teal-200',
    dotClass: 'bg-teal-500',
  },
  skipped: {
    label: 'Skipped',
    badgeClass: 'bg-orange-50 text-orange-700 border-orange-200',
    dotClass: 'bg-orange-500',
  },
  cancelled: {
    label: 'Cancelled',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    dotClass: 'bg-rose-500',
  },
  'no-show': {
    label: 'No Show',
    badgeClass: 'bg-red-50 text-red-700 border-red-200',
    dotClass: 'bg-red-500',
  },
};

/**
 * Normalize Axios responses or already-unwrapped API envelopes into inner payload data.
 */
export function unwrapData(response) {
  if (response == null) return null;
  if (response?.data?.success !== undefined && response.data.data !== undefined) {
    return response.data.data;
  }
  if (response?.success !== undefined && response.data !== undefined) {
    return response.data;
  }
  return response?.data ?? response;
}

/**
 * Extract a readable error message from Axios or backend ErrorResponse payloads.
 */
export function extractErrorMessage(err, fallback = 'Something went wrong. Please try again.') {
  const apiMessage =
    err?.response?.data?.message ||
    err?.data?.message ||
    err?.message;
  const validationErrors = err?.response?.data?.errors;

  if (Array.isArray(validationErrors) && validationErrors.length > 0) {
    const first = validationErrors[0];
    return typeof first === 'string' ? first : first?.msg || first?.message || apiMessage || fallback;
  }

  return apiMessage || fallback;
}

/**
 * Return local calendar date formatted as YYYY-MM-DD.
 */
export function getLocalTodayDate() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Format 24-hour "HH:MM" strings into readable 12-hour format (e.g. "09:30 AM").
 */
export function formatTime12h(timeStr) {
  if (!timeStr || typeof timeStr !== 'string') return '—';
  const match = timeStr.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return timeStr;

  const hours24 = Number(match[1]);
  const minutes = match[2];
  const period = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 || 12;
  return `${hours12}:${minutes} ${period}`;
}

/**
 * Format an ISO timestamp into a concise local time string (e.g. "10:42 AM").
 */
export function formatTimestampTime(dateValue) {
  if (!dateValue) return '—';
  const parsed = new Date(dateValue);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

/**
 * Format a date string or Date into a readable calendar label (e.g. "Sun, 29 Nov 2026").
 */
export function formatDisplayDate(dateValue) {
  if (!dateValue) return '—';
  const normalized =
    typeof dateValue === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateValue.trim())
      ? `${dateValue.trim()}T00:00:00`
      : dateValue;
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleDateString([], {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/**
 * Lookup status label and Tailwind badge styling uniformly.
 */
export function getStatusMeta(status) {
  return (
    STATUS_BADGE_MAP[status] || {
      label: status ? String(status).replace(/-/g, ' ') : 'Unknown',
      badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
      dotClass: 'bg-slate-400',
    }
  );
}

/**
 * Compute integer minutes from "HH:MM" for chronological sorting, defaulting walk-ins last.
 */
function toSortMinutes(startTime) {
  if (!startTime || typeof startTime !== 'string') return Number.MAX_SAFE_INTEGER;
  const match = startTime.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return Number.MAX_SAFE_INTEGER;
  return Number(match[1]) * 60 + Number(match[2]);
}

/**
 * Sort appointments chronologically by startTime, then tokenNumber, then createdAt.
 */
export function sortAppointmentsByTime(appointments = []) {
  return [...appointments].sort((a, b) => {
    const minDiff = toSortMinutes(a.startTime) - toSortMinutes(b.startTime);
    if (minDiff !== 0) return minDiff;

    const tokenA = Number.isFinite(Number(a.tokenNumber)) ? Number(a.tokenNumber) : Number.MAX_SAFE_INTEGER;
    const tokenB = Number.isFinite(Number(b.tokenNumber)) ? Number(b.tokenNumber) : Number.MAX_SAFE_INTEGER;
    if (tokenA !== tokenB) return tokenA - tokenB;

    return new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime();
  });
}

/**
 * Resolve the authenticated doctor's profile from AuthContext or GET /api/doctors/profile.
 */
export async function resolveDoctorProfile(authContext) {
  const cachedProfile =
    authContext?.doctorProfile ||
    authContext?.user?.doctorProfile ||
    null;

  if (cachedProfile?._id) {
    return cachedProfile;
  }

  const response = await getDoctorProfile();
  return unwrapData(response);
}

/**
 * Extract the Socket.IO client instance and connection flag regardless of hook return shape.
 */
export function normalizeSocketContext(socketHookResult) {
  if (!socketHookResult) {
    return { socket: null, isConnected: false };
  }

  if (typeof socketHookResult.on === 'function') {
    return {
      socket: socketHookResult,
      isConnected: Boolean(socketHookResult.connected),
    };
  }

  const socket = socketHookResult.socket || null;
  const isConnected =
    typeof socketHookResult.isConnected === 'boolean'
      ? socketHookResult.isConnected
      : Boolean(socket?.connected);

  return { socket, isConnected };
}

/**
 * Get initials from a full name for avatar fallbacks.
 */
export function getInitials(name) {
  if (!name || typeof name !== 'string') return 'P';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'P';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
