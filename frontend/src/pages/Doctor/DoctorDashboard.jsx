import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  CalendarCheck,
  UserCheck,
  Users,
  Clock,
  PhoneCall,
  CalendarDays,
  ArrowRight,
  RefreshCw,
  Activity,
  AlertCircle,
  CheckCircle2,
  Stethoscope,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';

import DashboardLayout from '../../components/DashboardLayout';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../hooks/useSocket';
import { getDoctorStats } from '../../services/dashboardService';
import { getDoctorQueue, callNextPatient } from '../../services/queueService';
import {
  DOCTOR_MENU_ITEMS,
  unwrapData,
  extractErrorMessage,
  formatTime12h,
  formatTimestampTime,
  getStatusMeta,
  sortAppointmentsByTime,
  resolveDoctorProfile,
  normalizeSocketContext,
  getInitials,
} from './doctorUtils';

function formatChartDayLabel(dateStr) {
  if (!dateStr) return '';
  const parsed = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString([], { weekday: 'short', day: 'numeric' });
}

export default function DoctorDashboard() {
  const navigate = useNavigate();
  const auth = useAuth();
  const authRef = useRef(auth);
  authRef.current = auth;
  const authKey = auth?.doctorProfile?._id || auth?.user?._id || '';
  const { socket, isConnected } = normalizeSocketContext(useSocket());

  const doctorProfileRef = useRef(null);
  const [doctorProfile, setDoctorProfile] = useState(null);
  const [dashboardData, setDashboardData] = useState(null);
  const [queueData, setQueueData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [callingNext, setCallingNext] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const doctorId = doctorProfile?._id || null;

  const loadDashboard = useCallback(
    async ({ silent = false } = {}) => {
      try {
        if (!silent) {
          setLoading(true);
        } else {
          setRefreshing(true);
        }

        const profile = doctorProfileRef.current?._id
          ? doctorProfileRef.current
          : await resolveDoctorProfile(authRef.current);

        if (profile?._id && !doctorProfileRef.current?._id) {
          doctorProfileRef.current = profile;
          setDoctorProfile(profile);
        }

        const resolvedDoctorId = profile?._id;
        const [statsRes, queueRes] = await Promise.all([
          getDoctorStats(),
          resolvedDoctorId ? getDoctorQueue(resolvedDoctorId) : Promise.resolve(null),
        ]);

        setDashboardData(unwrapData(statsRes));
        if (queueRes) {
          setQueueData(unwrapData(queueRes));
        }
      } catch (err) {
        setFeedback({
          type: 'error',
          message: extractErrorMessage(err, 'Failed to load doctor dashboard.'),
        });
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [authKey]
  );

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  // Subscribe to real-time queue and appointment events for this doctor
  useEffect(() => {
    if (!socket || !doctorId) return undefined;

    const joinRooms = () => {
      socket.emit('joinQueue', doctorId);
      socket.emit('joinDashboard');
    };

    joinRooms();

    const handleRealtimeRefresh = (payload) => {
      if (payload?.doctorId && String(payload.doctorId) !== String(doctorId)) {
        return;
      }
      loadDashboard({ silent: true });
    };

    const handleNewCheckIn = (payload) => {
      if (payload?.doctorId && String(payload.doctorId) !== String(doctorId)) {
        return;
      }
      const patientName = payload?.entry?.patientId?.name || 'A patient';
      setFeedback({
        type: 'info',
        message: `New check-in: Token #${payload?.tokenNumber ?? ''} (${patientName}) joined the queue.`,
      });
      loadDashboard({ silent: true });
    };

    socket.on('connect', joinRooms);
    socket.on('queue:updated', handleRealtimeRefresh);
    socket.on('queue:newCheckIn', handleNewCheckIn);
    socket.on('queue:patientCalled', handleRealtimeRefresh);
    socket.on('queue:closed', handleRealtimeRefresh);
    socket.on('appointment:booked', handleRealtimeRefresh);

    return () => {
      socket.emit('leaveQueue', doctorId);
      socket.off('connect', joinRooms);
      socket.off('queue:updated', handleRealtimeRefresh);
      socket.off('queue:newCheckIn', handleNewCheckIn);
      socket.off('queue:patientCalled', handleRealtimeRefresh);
      socket.off('queue:closed', handleRealtimeRefresh);
      socket.off('appointment:booked', handleRealtimeRefresh);
    };
  }, [socket, doctorId, loadDashboard]);

  const sortedTodayAppointments = useMemo(() => {
    const rawList = dashboardData?.todayAppointments?.list || [];
    return sortAppointmentsByTime(rawList);
  }, [dashboardData]);

  const queueStats = queueData?.stats || null;
  const queueEntries = queueData?.entries || [];

  const waitingEntries = useMemo(
    () => queueEntries.filter((entry) => entry.status === 'waiting'),
    [queueEntries]
  );

  const currentEntry = queueStats?.currentEntry || null;
  const queueStatus = queueStats?.queueStatus || 'not-started';

  const patientsSeenToday = useMemo(() => {
    const completedAppointmentsToday = sortedTodayAppointments.filter(
      (appt) => appt.status === 'completed'
    ).length;
    return Math.max(completedAppointmentsToday, queueStats?.totalCompleted ?? 0);
  }, [sortedTodayAppointments, queueStats]);

  const currentQueueLength = useMemo(() => {
    if (queueStats) {
      return (queueStats.totalWaiting || 0) + (queueStats.totalCalled || 0);
    }
    return dashboardData?.currentQueueLength ?? 0;
  }, [queueStats, dashboardData]);

  const chartData = useMemo(() => {
    const series = dashboardData?.weeklyAppointments || [];
    return series.map((item) => ({
      ...item,
      dayLabel: formatChartDayLabel(item.date),
      total: item.count || 0,
      completed: item.completed || 0,
    }));
  }, [dashboardData]);

  const handleCallNext = async () => {
    if (!doctorId) return;
    try {
      setCallingNext(true);
      setFeedback(null);
      const response = await callNextPatient(doctorId);
      const result = unwrapData(response);
      const patientName = result?.patient?.name || result?.queueEntry?.patientId?.name || 'Patient';
      setFeedback({
        type: 'success',
        message: `Called Token #${result?.tokenNumber ?? ''} (${patientName}).`,
      });
      await loadDashboard({ silent: true });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: extractErrorMessage(err, 'Unable to call next patient.'),
      });
    } finally {
      setCallingNext(false);
    }
  };

  const canCallNext =
    Boolean(doctorId) &&
    queueStatus !== 'closed' &&
    (queueStats?.totalInProgress || 0) === 0 &&
    waitingEntries.length > 0;

  const doctorName =
    doctorProfile?.userId?.name ||
    auth?.user?.name ||
    queueData?.doctor?.name ||
    'Doctor';

  const statCards = [
    {
      title: "Today's Appointments",
      value: dashboardData?.todayAppointments?.count ?? sortedTodayAppointments.length,
      subtitle: `${sortedTodayAppointments.filter((a) => a.status === 'confirmed').length} awaiting check-in`,
      icon: CalendarCheck,
      iconBg: 'bg-blue-50 text-blue-600',
    },
    {
      title: 'Patients Seen Today',
      value: patientsSeenToday,
      subtitle: `${dashboardData?.totalPatientsSeen ?? 0} total consultations all-time`,
      icon: UserCheck,
      iconBg: 'bg-emerald-50 text-emerald-600',
    },
    {
      title: 'Current Queue Length',
      value: currentQueueLength,
      subtitle:
        queueStatus === 'closed'
          ? 'Queue closed for today'
          : `${waitingEntries.length} waiting in line`,
      icon: Users,
      iconBg: 'bg-indigo-50 text-indigo-600',
    },
    {
      title: 'Avg Consultation Time',
      value: `${dashboardData?.averageConsultationTime ?? 0} min`,
      subtitle: `Slot target: ${doctorProfile?.appointmentDuration || queueData?.doctor?.appointmentDuration || 15} min`,
      icon: Clock,
      iconBg: 'bg-amber-50 text-amber-600',
    },
  ];

  return (
    <DashboardLayout title="Doctor Dashboard" menuItems={DOCTOR_MENU_ITEMS}>
      <div className="space-y-6">
        {/* Header Bar */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                Welcome back, Dr. {doctorName.replace(/^Dr\.?\s+/i, '')}
              </h1>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium border ${
                  isConnected
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-slate-100 text-slate-600 border-slate-200'
                }`}
              >
                {isConnected ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
                {isConnected ? 'Live' : 'Offline'}
              </span>
            </div>
            <p className="mt-1 text-sm text-slate-500">
              {doctorProfile?.specialization
                ? `${doctorProfile.specialization} • Daily practice overview & live queue control`
                : 'Daily practice overview, appointments, and real-time queue summary'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => loadDashboard({ silent: true })}
              disabled={refreshing}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <Link
              to="/doctor/schedule"
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-slate-50"
            >
              <CalendarDays className="h-4 w-4 text-slate-500" />
              View Schedule
            </Link>
            <button
              type="button"
              onClick={handleCallNext}
              disabled={!canCallNext || callingNext}
              title={
                !canCallNext
                  ? queueStatus === 'closed'
                    ? 'Queue is closed for today'
                    : (queueStats?.totalInProgress || 0) > 0
                    ? 'Complete the current in-progress consultation first'
                    : 'No waiting patients in the queue'
                  : 'Call next waiting patient'
              }
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-emerald-300"
            >
              <PhoneCall className="h-4 w-4" />
              {callingNext ? 'Calling...' : 'Call Next Patient'}
            </button>
          </div>
        </div>

        {/* Feedback Alert */}
        {feedback && (
          <div
            className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
              feedback.type === 'error'
                ? 'border-rose-200 bg-rose-50 text-rose-800'
                : feedback.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-blue-200 bg-blue-50 text-blue-800'
            }`}
          >
            <div className="flex items-center gap-2.5">
              {feedback.type === 'error' ? (
                <AlertCircle className="h-4 w-4 shrink-0" />
              ) : (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              )}
              <span>{feedback.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="text-xs font-medium underline hover:no-underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Loading Skeleton */}
        {loading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[1, 2, 3, 4].map((item) => (
              <div
                key={item}
                className="h-28 animate-pulse rounded-2xl border border-slate-200 bg-white p-5"
              />
            ))}
          </div>
        ) : (
          <>
            {/* KPI Stats Grid */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {statCards.map((card) => {
                const Icon = card.icon;
                return (
                  <div
                    key={card.title}
                    className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:shadow-md"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                          {card.title}
                        </p>
                        <p className="mt-2 text-3xl font-bold text-slate-900">
                          {card.value}
                        </p>
                        <p className="mt-1.5 text-xs text-slate-500">{card.subtitle}</p>
                      </div>
                      <div className={`rounded-xl p-3 ${card.iconBg}`}>
                        <Icon className="h-5 w-5" />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Upcoming Appointments Notice Banner */}
            {(dashboardData?.tomorrowAppointmentsCount > 0 || dashboardData?.upcomingAppointmentsCount > 0) && (
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 rounded-2xl border border-indigo-100 bg-gradient-to-r from-indigo-50/80 via-blue-50/60 to-white p-4 shadow-xs">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-xs">
                    <CalendarCheck className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      {dashboardData?.tomorrowAppointmentsCount > 0
                        ? `You have ${dashboardData.tomorrowAppointmentsCount} patient appointment(s) booked for tomorrow!`
                        : `You have ${dashboardData?.upcomingAppointmentsCount} upcoming patient appointment(s) scheduled.`}
                    </h3>
                    <p className="text-xs text-slate-600">
                      Patients have reserved consultation slots with you. You can review their details anytime.
                    </p>
                  </div>
                </div>
                <Link
                  to="/doctor/appointments"
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-indigo-700 transition"
                >
                  View Appointments Schedule
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            )}

            {/* Main Grid: Live Queue Status + Weekly Chart */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Current Queue Status Panel */}
              <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-5">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Activity className="h-5 w-5 text-indigo-600" />
                      <h2 className="text-lg font-semibold text-slate-900">
                        Current Queue Status
                      </h2>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold capitalize ${
                        queueStatus === 'open'
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          : queueStatus === 'closed'
                          ? 'border-rose-200 bg-rose-50 text-rose-700'
                          : 'border-slate-200 bg-slate-100 text-slate-600'
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          queueStatus === 'open'
                            ? 'bg-emerald-500'
                            : queueStatus === 'closed'
                            ? 'bg-rose-500'
                            : 'bg-slate-400'
                        }`}
                      />
                      {queueStatus.replace('-', ' ')}
                    </span>
                  </div>

                  {/* Active Patient Highlight */}
                  <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4">
                    {currentEntry ? (
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
                            {currentEntry.status === 'in-progress'
                              ? 'Currently In Consultation'
                              : 'Called • Waiting to Enter'}
                          </p>
                          <p className="mt-1 truncate text-lg font-bold text-slate-900">
                            {currentEntry.patientId?.name || 'Patient'}
                          </p>
                          <p className="mt-0.5 text-sm text-slate-600 line-clamp-2">
                            {currentEntry.appointmentId?.reason || 'General consultation'}
                          </p>
                          <p className="mt-2 text-xs text-slate-500">
                            {currentEntry.startedAt
                              ? `Started at ${formatTimestampTime(currentEntry.startedAt)}`
                              : currentEntry.calledAt
                              ? `Called at ${formatTimestampTime(currentEntry.calledAt)}`
                              : `Checked in at ${formatTimestampTime(currentEntry.checkedInAt)}`}
                          </p>
                        </div>
                        <div className="shrink-0 rounded-xl bg-indigo-600 px-3.5 py-2 text-center text-white">
                          <span className="block text-[10px] font-medium uppercase tracking-wider opacity-80">
                            Token
                          </span>
                          <span className="text-xl font-extrabold">
                            #{currentEntry.tokenNumber}
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center gap-3 py-2 text-slate-500">
                        <Stethoscope className="h-8 w-8 shrink-0 text-slate-300" />
                        <div>
                          <p className="text-sm font-medium text-slate-700">
                            No active patient right now
                          </p>
                          <p className="text-xs text-slate-500">
                            {waitingEntries.length > 0
                              ? `${waitingEntries.length} patient(s) waiting — click Call Next Patient.`
                              : 'Patients checked in by reception will appear here automatically.'}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Mini Queue Counters */}
                  <div className="mt-4 grid grid-cols-3 gap-3 text-center">
                    <div className="rounded-xl border border-slate-100 bg-amber-50/60 p-3">
                      <p className="text-xl font-bold text-amber-700">
                        {queueStats?.totalWaiting ?? 0}
                      </p>
                      <p className="text-xs font-medium text-amber-700/80">Waiting</p>
                    </div>
                    <div className="rounded-xl border border-slate-100 bg-teal-50/60 p-3">
                      <p className="text-xl font-bold text-teal-700">
                        {queueStats?.totalCompleted ?? 0}
                      </p>
                      <p className="text-xs font-medium text-teal-700/80">Completed</p>
                    </div>
                    <div className="rounded-xl border border-slate-100 bg-orange-50/60 p-3">
                      <p className="text-xl font-bold text-orange-700">
                        {queueStats?.totalSkipped ?? 0}
                      </p>
                      <p className="text-xs font-medium text-orange-700/80">Skipped</p>
                    </div>
                  </div>

                  {waitingEntries.length > 0 && (
                    <div className="mt-4 flex items-center justify-between rounded-lg border border-dashed border-slate-200 px-3.5 py-2.5 text-sm">
                      <span className="text-slate-500">Next in line:</span>
                      <span className="font-semibold text-slate-800">
                        Token #{waitingEntries[0].tokenNumber} •{' '}
                        {waitingEntries[0].patientId?.name || 'Patient'}
                      </span>
                    </div>
                  )}
                </div>

                <div className="mt-5 flex items-center gap-3 border-t border-slate-100 pt-4">
                  <button
                    type="button"
                    onClick={() => navigate('/doctor/queue')}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800"
                  >
                    Open Live Queue Console
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Weekly Appointments Chart */}
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-7">
                <div className="mb-4 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h2 className="text-lg font-semibold text-slate-900">
                      Weekly Appointments
                    </h2>
                    <p className="text-xs text-slate-500">
                      Last 7 days total vs completed consultations
                    </p>
                  </div>
                </div>

                {chartData.length > 0 ? (
                  <div className="h-72 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={chartData}
                        margin={{ top: 10, right: 12, left: -16, bottom: 0 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                        <XAxis
                          dataKey="dayLabel"
                          tick={{ fill: '#64748b', fontSize: 12 }}
                          axisLine={{ stroke: '#cbd5e1' }}
                          tickLine={false}
                        />
                        <YAxis
                          allowDecimals={false}
                          tick={{ fill: '#64748b', fontSize: 12 }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip
                          contentStyle={{
                            borderRadius: '12px',
                            borderColor: '#e2e8f0',
                            boxShadow: '0 4px 12px rgba(15, 23, 42, 0.08)',
                          }}
                        />
                        <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                        <Bar
                          dataKey="total"
                          name="Total Appointments"
                          fill="#4f46e5"
                          radius={[6, 6, 0, 0]}
                          maxBarSize={36}
                        />
                        <Bar
                          dataKey="completed"
                          name="Completed"
                          fill="#10b981"
                          radius={[6, 6, 0, 0]}
                          maxBarSize={36}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <div className="flex h-72 items-center justify-center rounded-xl border border-dashed border-slate-200 text-sm text-slate-500">
                    No appointment history available for the past 7 days.
                  </div>
                )}
              </div>
            </div>

            {/* Today's Appointments List */}
            <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="flex flex-col gap-2 border-b border-slate-100 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900">
                    Today&apos;s Appointments
                  </h2>
                  <p className="text-xs text-slate-500">
                    Chronological schedule ({sortedTodayAppointments.length} total)
                  </p>
                </div>
                <Link
                  to="/doctor/appointments"
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-600 hover:text-indigo-700"
                >
                  Manage All Appointments
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>

              {sortedTodayAppointments.length === 0 ? (
                <div className="px-6 py-12 text-center">
                  <CalendarDays className="mx-auto h-10 w-10 text-slate-300" />
                  <p className="mt-3 text-sm font-medium text-slate-700">
                    No appointments scheduled for today
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    New bookings and walk-in patients will appear here automatically.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {sortedTodayAppointments.map((appointment) => {
                    const patient = appointment.patientId || {};
                    const statusMeta = getStatusMeta(appointment.status);
                    return (
                      <div
                        key={appointment._id}
                        className="flex flex-col gap-3 px-6 py-4 transition hover:bg-slate-50/70 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="flex items-start gap-3.5 min-w-0">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-sm font-bold text-indigo-700">
                            {patient.profileImage ? (
                              <img
                                src={patient.profileImage}
                                alt={patient.name || 'Patient'}
                                className="h-10 w-10 rounded-full object-cover"
                              />
                            ) : (
                              getInitials(patient.name)
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="truncate font-semibold text-slate-900">
                                {patient.name || 'Unknown Patient'}
                              </p>
                              {appointment.tokenNumber && (
                                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                                  Token #{appointment.tokenNumber}
                                </span>
                              )}
                              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs capitalize text-slate-600">
                                {appointment.appointmentType || 'scheduled'}
                              </span>
                            </div>
                            <p className="mt-0.5 truncate text-sm text-slate-500">
                              {appointment.reason || 'General consultation'}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-3 sm:shrink-0">
                          <div className="text-sm font-medium text-slate-700">
                            {appointment.startTime
                              ? `${formatTime12h(appointment.startTime)}${
                                  appointment.endTime
                                    ? ` - ${formatTime12h(appointment.endTime)}`
                                    : ''
                                }`
                              : 'Walk-in'}
                          </div>
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${statusMeta.badgeClass}`}
                          >
                            <span className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`} />
                            {statusMeta.label}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
