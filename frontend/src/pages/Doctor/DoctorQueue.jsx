import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Clock,
  FileText,
  ListChecks,
  Phone,
  PhoneCall,
  Play,
  Power,
  RefreshCw,
  SkipForward,
  Stethoscope,
  Timer,
  UserCheck,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';

import DashboardLayout from '../../components/DashboardLayout';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../hooks/useSocket';
import { getDoctorStats } from '../../services/dashboardService';
import {
  getDoctorQueue,
  callNextPatient,
  startConsultation,
  completeConsultation,
  skipPatient,
  closeQueue,
} from '../../services/queueService';
import {
  DOCTOR_MENU_ITEMS,
  unwrapData,
  extractErrorMessage,
  formatTime12h,
  formatTimestampTime,
  formatDisplayDate,
  getStatusMeta,
  resolveDoctorProfile,
  normalizeSocketContext,
  getInitials,
} from './doctorUtils';

function formatElapsedClock(startedAt, nowMs) {
  if (!startedAt) return '00:00';
  const startMs = new Date(startedAt).getTime();
  if (Number.isNaN(startMs)) return '00:00';
  const totalSeconds = Math.max(0, Math.floor((nowMs - startMs) / 1000));
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatWaitMinutes(checkedInAt, nowMs) {
  if (!checkedInAt) return '—';
  const startMs = new Date(checkedInAt).getTime();
  if (Number.isNaN(startMs)) return '—';
  const mins = Math.max(0, Math.floor((nowMs - startMs) / 60000));
  if (mins < 1) return 'Just arrived';
  if (mins < 60) return `${mins}m waiting`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return `${hrs}h ${rem}m waiting`;
}

export default function DoctorQueue() {
  const auth = useAuth();
  const authRef = useRef(auth);
  authRef.current = auth;
  const authKey = auth?.doctorProfile?._id || auth?.user?._id || '';
  const { socket, isConnected } = normalizeSocketContext(useSocket());

  const doctorIdRef = useRef(null);
  const [doctorId, setDoctorId] = useState(null);
  const [queueData, setQueueData] = useState(null);
  const [historicalAvgTime, setHistoricalAvgTime] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyAction, setBusyAction] = useState(null); // e.g. 'call-next', 'start-<id>', 'complete-<id>', 'skip-<id>', 'close-queue'
  const [consultationNotes, setConsultationNotes] = useState('');
  const [activeListTab, setActiveListTab] = useState('waiting');
  const [feedback, setFeedback] = useState(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Confirmation dialogs
  const [skipTarget, setSkipTarget] = useState(null);
  const [closeModalOpen, setCloseModalOpen] = useState(false);

  const loadQueue = useCallback(
    async ({ silent = false } = {}) => {
      try {
        if (!silent) {
          setLoading(true);
        } else {
          setRefreshing(true);
        }

        let resolvedDoctorId = doctorIdRef.current;
        if (!resolvedDoctorId) {
          const profile = await resolveDoctorProfile(authRef.current);
          resolvedDoctorId = profile?._id || null;
          if (resolvedDoctorId) {
            doctorIdRef.current = resolvedDoctorId;
            setDoctorId(resolvedDoctorId);
          }
        }

        if (!resolvedDoctorId) {
          throw new Error('Doctor profile could not be resolved for this account.');
        }

        const [queueRes, statsRes] = await Promise.all([
          getDoctorQueue(resolvedDoctorId),
          silent ? Promise.resolve(null) : getDoctorStats().catch(() => null),
        ]);

        const payload = unwrapData(queueRes);
        setQueueData(payload);

        if (statsRes) {
          const statsPayload = unwrapData(statsRes);
          if (typeof statsPayload?.averageConsultationTime === 'number') {
            setHistoricalAvgTime(statsPayload.averageConsultationTime);
          }
        }
      } catch (err) {
        setFeedback({
          type: 'error',
          message: extractErrorMessage(err, 'Failed to load live queue.'),
        });
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [authKey]
  );

  useEffect(() => {
    loadQueue();
  }, [loadQueue]);

  // Live 1-second timer for active consultation clock and waiting durations
  useEffect(() => {
    const interval = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  // Socket.IO room join and real-time listeners
  useEffect(() => {
    if (!socket || !doctorId) return undefined;

    const joinQueueRoom = () => {
      socket.emit('joinQueue', doctorId);
    };

    joinQueueRoom();

    const handleQueueUpdated = (payload) => {
      if (payload?.doctorId && String(payload.doctorId) !== String(doctorId)) {
        return;
      }
      // Immediately reflect updated stats, then refresh full populated entries
      if (payload?.stats) {
        setQueueData((prev) =>
          prev
            ? {
                ...prev,
                stats: { ...prev.stats, ...payload.stats },
                queue: prev.queue
                  ? { ...prev.queue, status: payload.queueStatus || prev.queue.status }
                  : prev.queue,
              }
            : prev
        );
      }
      loadQueue({ silent: true });
    };

    const handleNewCheckIn = (payload) => {
      if (payload?.doctorId && String(payload.doctorId) !== String(doctorId)) {
        return;
      }
      const patientName = payload?.entry?.patientId?.name || 'Patient';
      setFeedback({
        type: 'info',
        message: `New patient checked in: Token #${payload?.tokenNumber ?? ''} — ${patientName}`,
      });
      loadQueue({ silent: true });
    };

    const handlePatientCalled = (payload) => {
      if (payload?.doctorId && String(payload.doctorId) !== String(doctorId)) {
        return;
      }
      loadQueue({ silent: true });
    };

    const handleQueueClosed = (payload) => {
      if (payload?.doctorId && String(payload.doctorId) !== String(doctorId)) {
        return;
      }
      setFeedback({
        type: 'info',
        message: 'Today’s queue has been closed.',
      });
      loadQueue({ silent: true });
    };

    socket.on('connect', joinQueueRoom);
    socket.on('queue:updated', handleQueueUpdated);
    socket.on('queue:newCheckIn', handleNewCheckIn);
    socket.on('queue:patientCalled', handlePatientCalled);
    socket.on('queue:closed', handleQueueClosed);

    return () => {
      socket.emit('leaveQueue', doctorId);
      socket.off('connect', joinQueueRoom);
      socket.off('queue:updated', handleQueueUpdated);
      socket.off('queue:newCheckIn', handleNewCheckIn);
      socket.off('queue:patientCalled', handlePatientCalled);
      socket.off('queue:closed', handleQueueClosed);
    };
  }, [socket, doctorId, loadQueue]);

  const entries = useMemo(() => queueData?.entries || [], [queueData]);
  const stats = queueData?.stats || {};
  const queueStatus = stats.queueStatus || queueData?.queue?.status || 'not-started';

  const waitingEntries = useMemo(
    () => entries.filter((e) => e.status === 'waiting'),
    [entries]
  );

  const completedEntries = useMemo(
    () => entries.filter((e) => e.status === 'completed'),
    [entries]
  );

  const skippedEntries = useMemo(
    () => entries.filter((e) => e.status === 'skipped' || e.status === 'cancelled'),
    [entries]
  );

  const currentEntry = useMemo(() => {
    return (
      entries.find((e) => e.status === 'in-progress') ||
      entries.find((e) => e.status === 'called') ||
      stats.currentEntry ||
      null
    );
  }, [entries, stats.currentEntry]);

  // Reset notes draft whenever active patient changes
  useEffect(() => {
    setConsultationNotes('');
  }, [currentEntry?._id]);

  // Calculate average consultation duration for today's completed patients, fallback to historical average
  const averageTimeDisplay = useMemo(() => {
    const durations = completedEntries
      .filter((e) => e.startedAt && e.completedAt)
      .map((e) => (new Date(e.completedAt).getTime() - new Date(e.startedAt).getTime()) / 60000)
      .filter((mins) => Number.isFinite(mins) && mins >= 0);

    if (durations.length > 0) {
      const avg = durations.reduce((sum, val) => sum + val, 0) / durations.length;
      return `${Math.round(avg * 10) / 10} min`;
    }

    if (historicalAvgTime > 0) {
      return `${historicalAvgTime} min`;
    }

    return `${queueData?.doctor?.appointmentDuration || 15} min (est.)`;
  }, [completedEntries, historicalAvgTime, queueData]);

  const isInProgress = currentEntry?.status === 'in-progress';
  const isCalled = currentEntry?.status === 'called';
  const isQueueClosed = queueStatus === 'closed';
  const canCallNext =
    Boolean(doctorId) &&
    !isQueueClosed &&
    !isInProgress &&
    waitingEntries.length > 0;

  const handleCallNext = async () => {
    if (!doctorId) return;
    try {
      setBusyAction('call-next');
      setFeedback(null);
      const res = await callNextPatient(doctorId);
      const result = unwrapData(res);
      const name = result?.patient?.name || result?.queueEntry?.patientId?.name || 'Patient';
      setFeedback({
        type: 'success',
        message: `Token #${result?.tokenNumber ?? ''} (${name}) has been called to the consultation room.`,
      });
      await loadQueue({ silent: true });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: extractErrorMessage(err, 'Unable to call the next patient.'),
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleStartConsultation = async (entry) => {
    const target = entry || currentEntry || waitingEntries[0];
    if (!target?._id) return;

    try {
      setBusyAction(`start-${target._id}`);
      setFeedback(null);
      await startConsultation(target._id);
      setFeedback({
        type: 'success',
        message: `Consultation started for Token #${target.tokenNumber} (${target.patientId?.name || 'Patient'}).`,
      });
      await loadQueue({ silent: true });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: extractErrorMessage(err, 'Unable to start consultation.'),
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleCompleteConsultation = async () => {
    if (!currentEntry?._id) return;
    try {
      setBusyAction(`complete-${currentEntry._id}`);
      setFeedback(null);
      const payload = consultationNotes.trim()
        ? { notes: consultationNotes.trim() }
        : {};
      const res = await completeConsultation(currentEntry._id, payload);
      const data = unwrapData(res);
      const nextMsg = data?.nextPatient
        ? ` Next waiting: Token #${data.nextPatient.tokenNumber} (${data.nextPatient.patientId?.name || 'Patient'}).`
        : '';
      setFeedback({
        type: 'success',
        message: `Completed consultation for Token #${currentEntry.tokenNumber}.${nextMsg}`,
      });
      setConsultationNotes('');
      await loadQueue({ silent: true });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: extractErrorMessage(err, 'Unable to complete consultation.'),
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleConfirmSkip = async () => {
    if (!skipTarget?._id) return;
    try {
      setBusyAction(`skip-${skipTarget._id}`);
      setFeedback(null);
      await skipPatient(skipTarget._id);
      setFeedback({
        type: 'info',
        message: `Token #${skipTarget.tokenNumber} (${skipTarget.patientId?.name || 'Patient'}) was marked as skipped.`,
      });
      setSkipTarget(null);
      await loadQueue({ silent: true });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: extractErrorMessage(err, 'Unable to skip patient.'),
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleConfirmCloseQueue = async () => {
    if (!doctorId) return;
    try {
      setBusyAction('close-queue');
      setFeedback(null);
      await closeQueue(doctorId);
      setCloseModalOpen(false);
      setFeedback({
        type: 'info',
        message: 'Today’s queue is now closed. No new check-ins will be accepted.',
      });
      await loadQueue({ silent: true });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: extractErrorMessage(err, 'Unable to close queue.'),
      });
    } finally {
      setBusyAction(null);
    }
  };

  const statItems = [
    {
      label: 'Total Today',
      value: stats.totalEntries ?? entries.length,
      sub: stats.lastToken ? `Last token #${stats.lastToken}` : 'No tokens issued',
      icon: ListChecks,
      tone: 'bg-slate-100 text-slate-700',
    },
    {
      label: 'Completed',
      value: stats.totalCompleted ?? completedEntries.length,
      sub: `${stats.totalSkipped ?? 0} skipped today`,
      icon: UserCheck,
      tone: 'bg-teal-50 text-teal-600',
    },
    {
      label: 'Waiting',
      value: stats.totalWaiting ?? waitingEntries.length,
      sub: stats.totalCalled ? `${stats.totalCalled} called now` : 'Ready in queue',
      icon: Users,
      tone: 'bg-amber-50 text-amber-600',
    },
    {
      label: 'Average Time',
      value: averageTimeDisplay,
      sub: 'Per consultation',
      icon: Clock,
      tone: 'bg-indigo-50 text-indigo-600',
    },
  ];

  const displayedListEntries =
    activeListTab === 'waiting'
      ? waitingEntries
      : activeListTab === 'completed'
      ? completedEntries
      : skippedEntries;

  return (
    <DashboardLayout title="Live Queue" menuItems={DOCTOR_MENU_ITEMS}>
      <div className="space-y-6">
        {/* Top Command Header */}
        <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                Live Patient Queue
              </h1>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 text-xs font-semibold uppercase tracking-wide ${
                  queueStatus === 'open'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                    : queueStatus === 'closed'
                    ? 'border-rose-200 bg-rose-50 text-rose-700'
                    : 'border-slate-200 bg-slate-100 text-slate-600'
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    queueStatus === 'open'
                      ? 'animate-pulse bg-emerald-500'
                      : queueStatus === 'closed'
                      ? 'bg-rose-500'
                      : 'bg-slate-400'
                  }`}
                />
                {queueStatus.replace('-', ' ')}
              </span>

              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                  isConnected
                    ? 'border-teal-200 bg-teal-50 text-teal-700'
                    : 'border-amber-200 bg-amber-50 text-amber-700'
                }`}
              >
                {isConnected ? (
                  <Wifi className="h-3.5 w-3.5" />
                ) : (
                  <WifiOff className="h-3.5 w-3.5" />
                )}
                {isConnected ? 'Real-Time Sync Active' : 'Connecting Socket...'}
              </span>
            </div>

            <p className="text-sm text-slate-500">
              {queueData?.doctor?.name ? `Dr. ${queueData.doctor.name} • ` : ''}
              {queueData?.doctor?.specialization ? `${queueData.doctor.specialization} • ` : ''}
              {formatDisplayDate(queueData?.queueDate || new Date())}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => loadQueue({ silent: true })}
              disabled={refreshing}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
              Refresh
            </button>

            <button
              type="button"
              onClick={() => setCloseModalOpen(true)}
              disabled={isQueueClosed || busyAction === 'close-queue'}
              className="inline-flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-semibold text-rose-700 transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Power className="h-4 w-4" />
              {isQueueClosed ? 'Queue Closed' : 'Close Queue'}
            </button>

            <button
              type="button"
              onClick={handleCallNext}
              disabled={!canCallNext || busyAction === 'call-next'}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white shadow-lg shadow-emerald-600/20 transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-emerald-300 disabled:shadow-none"
            >
              <PhoneCall className="h-4 w-4" />
              {busyAction === 'call-next'
                ? 'Calling...'
                : waitingEntries[0]
                ? `Call Next (#${waitingEntries[0].tokenNumber})`
                : 'Call Next'}
            </button>
          </div>
        </div>

        {/* Live Feedback Banner */}
        {feedback && (
          <div
            className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm shadow-sm ${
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
              <span className="font-medium">{feedback.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="text-xs font-semibold underline hover:no-underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Queue Statistics Row */}
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {statItems.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.label}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    {item.label}
                  </span>
                  <span className={`rounded-lg p-2 ${item.tone}`}>
                    <Icon className="h-4 w-4" />
                  </span>
                </div>
                <p className="mt-2 text-2xl font-bold text-slate-900">{item.value}</p>
                <p className="mt-0.5 text-xs text-slate-500">{item.sub}</p>
              </div>
            );
          })}
        </div>

        {loading ? (
          <div className="h-72 animate-pulse rounded-2xl border border-slate-200 bg-white" />
        ) : (
          <>
            {/* HERO PANEL: Current Patient */}
            <section
              aria-label="Current Patient Panel"
              className={`relative overflow-hidden rounded-2xl border-2 bg-white shadow-md transition ${
                isInProgress
                  ? 'border-emerald-500 ring-4 ring-emerald-500/10'
                  : isCalled
                  ? 'border-indigo-500 ring-4 ring-indigo-500/10'
                  : 'border-slate-200'
              }`}
            >
              {/* Status Strip */}
              <div
                className={`flex flex-wrap items-center justify-between gap-3 px-6 py-3 text-xs font-bold uppercase tracking-wider ${
                  isInProgress
                    ? 'bg-emerald-600 text-white'
                    : isCalled
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                <div className="flex items-center gap-2">
                  <Activity className="h-4 w-4" />
                  <span>
                    {isInProgress
                      ? 'Current Patient • Consultation In Progress'
                      : isCalled
                      ? 'Current Patient • Called to Consultation Room'
                      : 'Consultation Room Standby'}
                  </span>
                </div>

                {isInProgress && currentEntry?.startedAt && (
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 font-mono text-xs text-white">
                    <Timer className="h-3.5 w-3.5" />
                    Elapsed: {formatElapsedClock(currentEntry.startedAt, nowMs)}
                  </div>
                )}
              </div>

              {currentEntry ? (
                <div className="p-6">
                  <div className="flex flex-col gap-6 xl:flex-row xl:items-start xl:justify-between">
                    {/* Left: Token + Patient Identity + Complaint */}
                    <div className="flex flex-col gap-5 sm:flex-row sm:items-start flex-1 min-w-0">
                      {/* Large Token Badge */}
                      <div
                        className={`flex h-24 w-24 shrink-0 flex-col items-center justify-center rounded-2xl text-white shadow-md ${
                          isInProgress ? 'bg-emerald-600' : 'bg-indigo-600'
                        }`}
                      >
                        <span className="text-[11px] font-semibold uppercase tracking-widest opacity-85">
                          Token
                        </span>
                        <span className="text-4xl font-black leading-none">
                          #{currentEntry.tokenNumber}
                        </span>
                      </div>

                      <div className="flex-1 min-w-0 space-y-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2.5">
                            <h2 className="text-2xl font-bold text-slate-900">
                              {currentEntry.patientId?.name || 'Patient'}
                            </h2>
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                                getStatusMeta(currentEntry.status).badgeClass
                              }`}
                            >
                              {getStatusMeta(currentEntry.status).label}
                            </span>
                            {currentEntry.appointmentId?.appointmentType && (
                              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium capitalize text-slate-600">
                                {currentEntry.appointmentId.appointmentType}
                              </span>
                            )}
                          </div>

                          <div className="mt-1.5 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-slate-500">
                            {currentEntry.patientId?.phone && (
                              <span className="inline-flex items-center gap-1.5">
                                <Phone className="h-3.5 w-3.5 text-slate-400" />
                                {currentEntry.patientId.phone}
                              </span>
                            )}
                            {currentEntry.appointmentId?.startTime && (
                              <span className="inline-flex items-center gap-1.5">
                                <Clock className="h-3.5 w-3.5 text-slate-400" />
                                Slot: {formatTime12h(currentEntry.appointmentId.startTime)}
                              </span>
                            )}
                            <span>
                              Checked in: {formatTimestampTime(currentEntry.checkedInAt)}
                            </span>
                            {currentEntry.startedAt ? (
                              <span className="font-semibold text-emerald-700">
                                Started at: {formatTimestampTime(currentEntry.startedAt)}
                              </span>
                            ) : currentEntry.calledAt ? (
                              <span className="font-semibold text-indigo-700">
                                Called at: {formatTimestampTime(currentEntry.calledAt)}
                              </span>
                            ) : null}
                          </div>
                        </div>

                        {/* Reason / Complaint Card */}
                        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                          <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                            <FileText className="h-3.5 w-3.5" />
                            Chief Complaint / Reason
                          </p>
                          <p className="mt-1 text-base font-medium text-slate-800">
                            {currentEntry.appointmentId?.reason ||
                              'No chief complaint recorded for this appointment.'}
                          </p>
                        </div>

                        {/* Consultation Notes input when in-progress */}
                        {isInProgress && (
                          <div>
                            <label
                              htmlFor="consultation-notes"
                              className="block text-xs font-semibold uppercase tracking-wider text-slate-500"
                            >
                              Consultation Notes (optional, saved on completion)
                            </label>
                            <textarea
                              id="consultation-notes"
                              rows={2}
                              maxLength={2000}
                              value={consultationNotes}
                              onChange={(e) => setConsultationNotes(e.target.value)}
                              placeholder="Enter diagnosis summary, prescription instructions, or follow-up notes..."
                              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                            />
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Right: Primary Consultation Controls */}
                    <div className="flex flex-col gap-2.5 xl:w-64 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleStartConsultation(currentEntry)}
                        disabled={!isCalled || busyAction === `start-${currentEntry._id}`}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
                      >
                        <Play className="h-4 w-4" />
                        {busyAction === `start-${currentEntry._id}`
                          ? 'Starting...'
                          : isInProgress
                          ? 'Consultation Started'
                          : 'Start Consultation'}
                      </button>

                      <button
                        type="button"
                        onClick={handleCompleteConsultation}
                        disabled={
                          !isInProgress || busyAction === `complete-${currentEntry._id}`
                        }
                        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        {busyAction === `complete-${currentEntry._id}`
                          ? 'Completing...'
                          : 'Complete Consultation'}
                      </button>

                      <button
                        type="button"
                        onClick={() => setSkipTarget(currentEntry)}
                        disabled={
                          isInProgress ||
                          !['called', 'waiting'].includes(currentEntry.status) ||
                          busyAction === `skip-${currentEntry._id}`
                        }
                        title={
                          isInProgress
                            ? 'Complete an in-progress consultation instead of skipping'
                            : 'Skip patient if absent'
                        }
                        className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm font-semibold text-amber-800 transition hover:bg-amber-100 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400"
                      >
                        <SkipForward className="h-4 w-4" />
                        Skip Patient
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                /* Empty Current Patient Hero */
                <div className="flex flex-col items-center justify-between gap-6 p-8 text-center sm:flex-row sm:text-left">
                  <div className="flex flex-col items-center gap-4 sm:flex-row">
                    <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                      <Stethoscope className="h-8 w-8" />
                    </div>
                    <div>
                      <h2 className="text-xl font-bold text-slate-900">
                        No Patient Currently Called or In Consultation
                      </h2>
                      <p className="mt-1 text-sm text-slate-500">
                        {waitingEntries.length > 0
                          ? `${waitingEntries.length} patient(s) are checked in and waiting. Call the next patient when ready.`
                          : isQueueClosed
                          ? 'Today’s queue is closed and all active tokens are finished.'
                          : 'Waiting for reception to check in patients for today.'}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 shrink-0">
                    {waitingEntries.length > 0 && !isQueueClosed && (
                      <>
                        <button
                          type="button"
                          onClick={handleCallNext}
                          disabled={busyAction === 'call-next'}
                          className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-6 py-3.5 text-base font-bold text-white shadow-lg shadow-emerald-600/20 transition hover:bg-emerald-700 disabled:opacity-60"
                        >
                          <PhoneCall className="h-5 w-5" />
                          {busyAction === 'call-next'
                            ? 'Calling Next...'
                            : `Call Next (#${waitingEntries[0].tokenNumber})`}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleStartConsultation(waitingEntries[0])}
                          disabled={busyAction === `start-${waitingEntries[0]._id}`}
                          className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3.5 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-100"
                        >
                          <Play className="h-4 w-4" />
                          Start #{waitingEntries[0].tokenNumber} Directly
                        </button>
                      </>
                    )}
                  </div>
                </div>
              )}
            </section>

            {/* Waiting List & Queue History Section */}
            <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="flex flex-col gap-3 border-b border-slate-100 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-2">
                  {[
                    { key: 'waiting', label: 'Waiting List', count: waitingEntries.length },
                    { key: 'completed', label: 'Completed', count: completedEntries.length },
                    { key: 'skipped', label: 'Skipped / Cancelled', count: skippedEntries.length },
                  ].map((tab) => {
                    const active = activeListTab === tab.key;
                    return (
                      <button
                        key={tab.key}
                        type="button"
                        onClick={() => setActiveListTab(tab.key)}
                        className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-semibold transition ${
                          active
                            ? 'bg-slate-900 text-white'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                        }`}
                      >
                        <span>{tab.label}</span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-xs ${
                            active ? 'bg-white/20 text-white' : 'bg-white text-slate-700'
                          }`}
                        >
                          {tab.count}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {activeListTab === 'waiting' && waitingEntries.length > 0 && (
                  <p className="text-xs font-medium text-slate-500">
                    Ordered by token number • Next up:{' '}
                    <span className="font-bold text-slate-800">
                      Token #{waitingEntries[0].tokenNumber}
                    </span>
                  </p>
                )}
              </div>

              {displayedListEntries.length === 0 ? (
                <div className="px-6 py-12 text-center">
                  <Users className="mx-auto h-10 w-10 text-slate-300" />
                  <p className="mt-3 text-sm font-semibold text-slate-700">
                    {activeListTab === 'waiting'
                      ? 'No patients waiting in the queue'
                      : activeListTab === 'completed'
                      ? 'No consultations completed yet today'
                      : 'No skipped or cancelled queue entries today'}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {activeListTab === 'waiting'
                      ? 'New check-ins will appear here immediately via real-time Socket.IO updates.'
                      : 'Entries will appear here as consultations are processed.'}
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {displayedListEntries.map((entry, idx) => {
                    const patient = entry.patientId || {};
                    const appt = entry.appointmentId || {};
                    const statusMeta = getStatusMeta(entry.status);
                    const isNextUp = activeListTab === 'waiting' && idx === 0;

                    return (
                      <div
                        key={entry._id}
                        className={`flex flex-col gap-4 px-6 py-4 transition sm:flex-row sm:items-center sm:justify-between ${
                          isNextUp ? 'bg-emerald-50/40' : 'hover:bg-slate-50/70'
                        }`}
                      >
                        <div className="flex items-start gap-4 min-w-0">
                          {/* Token Pill */}
                          <div
                            className={`flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl font-bold ${
                              isNextUp
                                ? 'bg-emerald-600 text-white shadow-sm'
                                : 'bg-slate-100 text-slate-800'
                            }`}
                          >
                            <span className="text-[10px] uppercase opacity-75">Tok</span>
                            <span className="text-base leading-none">
                              #{entry.tokenNumber}
                            </span>
                          </div>

                          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-700">
                            {patient.profileImage ? (
                              <img
                                src={patient.profileImage}
                                alt={patient.name || 'Patient'}
                                className="h-11 w-11 rounded-full object-cover"
                              />
                            ) : (
                              getInitials(patient.name)
                            )}
                          </div>

                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="font-bold text-slate-900">
                                {patient.name || 'Patient'}
                              </p>
                              {isNextUp && (
                                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-emerald-700">
                                  Next Up
                                </span>
                              )}
                              <span
                                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${statusMeta.badgeClass}`}
                              >
                                {statusMeta.label}
                              </span>
                              {appt.appointmentType && (
                                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs capitalize text-slate-600">
                                  {appt.appointmentType}
                                </span>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                              <span>
                                Checked in:{' '}
                                <strong className="text-slate-700">
                                  {formatTimestampTime(entry.checkedInAt)}
                                </strong>
                              </span>
                              {entry.status === 'waiting' && (
                                <span className="font-medium text-amber-700">
                                  {formatWaitMinutes(entry.checkedInAt, nowMs)}
                                </span>
                              )}
                              {appt.startTime && (
                                <span>Slot: {formatTime12h(appt.startTime)}</span>
                              )}
                              {patient.phone && <span>{patient.phone}</span>}
                              {entry.completedAt && (
                                <span className="text-teal-700">
                                  Completed: {formatTimestampTime(entry.completedAt)}
                                </span>
                              )}
                            </div>

                            {appt.reason && (
                              <p className="text-sm text-slate-600 line-clamp-1">
                                {appt.reason}
                              </p>
                            )}
                          </div>
                        </div>

                        {entry.status === 'waiting' && (
                          <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                            <button
                              type="button"
                              onClick={() => handleStartConsultation(entry)}
                              disabled={
                                isInProgress || busyAction === `start-${entry._id}`
                              }
                              title={
                                isInProgress
                                  ? 'Complete current consultation before starting another'
                                  : 'Start consultation with this patient'
                              }
                              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
                            >
                              <Play className="h-3.5 w-3.5" />
                              {busyAction === `start-${entry._id}`
                                ? 'Starting...'
                                : 'Start Consultation'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setSkipTarget(entry)}
                              disabled={busyAction === `skip-${entry._id}`}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 transition hover:bg-amber-100 disabled:opacity-50"
                            >
                              <SkipForward className="h-3.5 w-3.5" />
                              Skip
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        )}
      </div>

      {/* Confirm Skip Patient Modal */}
      {skipTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="rounded-xl bg-amber-100 p-2.5 text-amber-700">
                  <SkipForward className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900">
                    Skip Token #{skipTarget.tokenNumber}?
                  </h3>
                  <p className="text-xs text-slate-500">
                    {skipTarget.patientId?.name || 'Patient'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSkipTarget(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-4 text-sm text-slate-600">
              This will mark Token #{skipTarget.tokenNumber} as skipped and remove them
              from the active waiting line.
            </p>
            <div className="mt-6 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setSkipTarget(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmSkip}
                disabled={busyAction === `skip-${skipTarget._id}`}
                className="rounded-xl bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
              >
                {busyAction === `skip-${skipTarget._id}` ? 'Skipping...' : 'Confirm Skip'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Close Queue Modal */}
      {closeModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="rounded-xl bg-rose-100 p-2.5 text-rose-700">
                  <Power className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900">
                    Close Today&apos;s Queue?
                  </h3>
                  <p className="text-xs text-slate-500">
                    {waitingEntries.length} patient(s) currently waiting
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCloseModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-4 text-sm text-slate-600">
              Closing the queue stops new patient check-ins for today. Any consultation
              currently in progress can still be completed.
            </p>
            <div className="mt-6 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setCloseModalOpen(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Keep Open
              </button>
              <button
                type="button"
                onClick={handleConfirmCloseQueue}
                disabled={busyAction === 'close-queue'}
                className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {busyAction === 'close-queue' ? 'Closing...' : 'Yes, Close Queue'}
              </button>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
