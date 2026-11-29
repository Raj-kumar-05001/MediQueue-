import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  Play,
  RefreshCw,
  Search,
  User,
  Phone,
  Mail,
  FileText,
  X,
  AlertCircle,
  CheckCircle2,
  ArrowRight,
  Droplets,
  MapPin,
} from 'lucide-react';

import DashboardLayout from '../../components/DashboardLayout';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../hooks/useSocket';
import {
  getDoctorAppointments,
  getAppointmentById,
} from '../../services/appointmentService';
import { getDoctorQueue, startConsultation } from '../../services/queueService';
import {
  DOCTOR_MENU_ITEMS,
  unwrapData,
  extractErrorMessage,
  getLocalTodayDate,
  formatTime12h,
  formatDisplayDate,
  getStatusMeta,
  sortAppointmentsByTime,
  resolveDoctorProfile,
  normalizeSocketContext,
  getInitials,
} from './doctorUtils';

const STATUS_TABS = [
  { key: 'all', label: 'All' },
  { key: 'confirmed', label: 'Confirmed' },
  { key: 'in-queue', label: 'In Queue' },
  { key: 'completed', label: 'Completed' },
];

function shiftCalendarDate(dateStr, deltaDays) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const shifted = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const year = shifted.getUTCFullYear();
  const month = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const day = String(shifted.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export default function DoctorAppointments() {
  const navigate = useNavigate();
  const auth = useAuth();
  const authRef = useRef(auth);
  authRef.current = auth;
  const authKey = auth?.doctorProfile?._id || auth?.user?._id || '';
  const { socket } = normalizeSocketContext(useSocket());

  const todayDate = getLocalTodayDate();
  const tomorrowDate = useMemo(() => shiftCalendarDate(todayDate, 1), [todayDate]);
  const [selectedDate, setSelectedDate] = useState(todayDate);
  const [activeTab, setActiveTab] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  const doctorIdRef = useRef(null);
  const [doctorId, setDoctorId] = useState(null);
  const [appointments, setAppointments] = useState([]);
  const [queueEntriesByAppointment, setQueueEntriesByAppointment] = useState({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [startingAppointmentId, setStartingAppointmentId] = useState(null);
  const [feedback, setFeedback] = useState(null);

  // Appointment details modal state
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [selectedAppointment, setSelectedAppointment] = useState(null);

  const loadAppointments = useCallback(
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

        const isToday = selectedDate === getLocalTodayDate();
        const [apptsRes, queueRes] = await Promise.all([
          getDoctorAppointments({ date: selectedDate }),
          isToday && resolvedDoctorId
            ? getDoctorQueue(resolvedDoctorId)
            : Promise.resolve(null),
        ]);

        const list = unwrapData(apptsRes);
        setAppointments(Array.isArray(list) ? list : []);

        if (queueRes) {
          const queuePayload = unwrapData(queueRes);
          const entries = queuePayload?.entries || [];
          const entryMap = {};
          for (const entry of entries) {
            const apptId = entry.appointmentId?._id || entry.appointmentId;
            if (apptId) {
              entryMap[String(apptId)] = entry;
            }
          }
          setQueueEntriesByAppointment(entryMap);
        } else {
          setQueueEntriesByAppointment({});
        }
      } catch (err) {
        setFeedback({
          type: 'error',
          message: extractErrorMessage(err, 'Failed to load appointments.'),
        });
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [authKey, selectedDate]
  );

  useEffect(() => {
    loadAppointments();
  }, [loadAppointments]);

  // Real-time refresh when queue changes or a new appointment is booked
  useEffect(() => {
    if (!socket || !doctorId) return undefined;

    const joinRooms = () => {
      socket.emit('joinQueue', doctorId);
    };
    joinRooms();

    const handleRefresh = (payload) => {
      if (payload?.doctorId && String(payload.doctorId) !== String(doctorId)) {
        return;
      }
      loadAppointments({ silent: true });
    };

    socket.on('connect', joinRooms);
    socket.on('queue:updated', handleRefresh);
    socket.on('queue:newCheckIn', handleRefresh);
    socket.on('appointment:booked', handleRefresh);

    return () => {
      socket.emit('leaveQueue', doctorId);
      socket.off('connect', joinRooms);
      socket.off('queue:updated', handleRefresh);
      socket.off('queue:newCheckIn', handleRefresh);
      socket.off('appointment:booked', handleRefresh);
    };
  }, [socket, doctorId, loadAppointments]);

  const sortedAppointments = useMemo(
    () => sortAppointmentsByTime(appointments),
    [appointments]
  );

  const tabCounts = useMemo(() => {
    const counts = { all: sortedAppointments.length, confirmed: 0, 'in-queue': 0, completed: 0 };
    for (const appt of sortedAppointments) {
      if (appt.status === 'confirmed') counts.confirmed += 1;
      if (appt.status === 'in-queue' || appt.status === 'in-progress') {
        counts['in-queue'] += 1;
      }
      if (appt.status === 'completed') counts.completed += 1;
    }
    return counts;
  }, [sortedAppointments]);

  const filteredAppointments = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return sortedAppointments.filter((appt) => {
      if (activeTab === 'confirmed' && appt.status !== 'confirmed') return false;
      if (
        activeTab === 'in-queue' &&
        appt.status !== 'in-queue' &&
        appt.status !== 'in-progress'
      ) {
        return false;
      }
      if (activeTab === 'completed' && appt.status !== 'completed') return false;

      if (!query) return true;
      const patientName = appt.patientId?.name?.toLowerCase() || '';
      const reason = appt.reason?.toLowerCase() || '';
      const ref = appt.referenceNumber?.toLowerCase() || '';
      const phone = appt.patientId?.phone?.toLowerCase() || '';
      return (
        patientName.includes(query) ||
        reason.includes(query) ||
        ref.includes(query) ||
        phone.includes(query)
      );
    });
  }, [sortedAppointments, activeTab, searchQuery]);

  const handleOpenDetails = async (appointment) => {
    setSelectedAppointment(appointment);
    setDetailModalOpen(true);
    setDetailLoading(true);
    try {
      const res = await getAppointmentById(appointment._id);
      const detailed = unwrapData(res);
      if (detailed) {
        setSelectedAppointment(detailed);
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        message: extractErrorMessage(err, 'Failed to fetch full appointment details.'),
      });
    } finally {
      setDetailLoading(false);
    }
  };

  const handleStartConsultation = async (appointment) => {
    const queueEntry = queueEntriesByAppointment[String(appointment._id)];
    if (!queueEntry?._id) {
      setFeedback({
        type: 'error',
        message:
          'Queue entry not found for this appointment. Please verify the patient is checked into today’s queue.',
      });
      return;
    }

    try {
      setStartingAppointmentId(appointment._id);
      setFeedback(null);
      await startConsultation(queueEntry._id);
      navigate('/doctor/queue');
    } catch (err) {
      setFeedback({
        type: 'error',
        message: extractErrorMessage(err, 'Could not start consultation.'),
      });
    } finally {
      setStartingAppointmentId(null);
    }
  };

  const isTodaySelected = selectedDate === todayDate;

  return (
    <DashboardLayout title="Appointments" menuItems={DOCTOR_MENU_ITEMS}>
      <div className="space-y-6">
        {/* Header & Date Controls */}
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              My Appointments
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Showing schedule for{' '}
              <span className="font-semibold text-slate-700">
                {formatDisplayDate(selectedDate)}
              </span>
              {isTodaySelected && (
                <span className="ml-2 inline-flex items-center rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-semibold text-indigo-700">
                  Today
                </span>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
              <button
                type="button"
                onClick={() => setSelectedDate((prev) => shiftCalendarDate(prev, -1))}
                className="rounded-lg p-1.5 text-slate-600 transition hover:bg-slate-100"
                aria-label="Previous day"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <div className="relative flex items-center px-2">
                <Calendar className="mr-2 h-4 w-4 text-slate-400" />
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
                  className="border-0 bg-transparent text-sm font-medium text-slate-800 focus:outline-none"
                  aria-label="Select appointment date"
                />
              </div>
              <button
                type="button"
                onClick={() => setSelectedDate((prev) => shiftCalendarDate(prev, 1))}
                className="rounded-lg p-1.5 text-slate-600 transition hover:bg-slate-100"
                aria-label="Next day"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => setSelectedDate(todayDate)}
              className={`rounded-xl px-3 py-2 text-sm font-semibold transition ${
                isTodaySelected
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => setSelectedDate(tomorrowDate)}
              className={`rounded-xl px-3 py-2 text-sm font-semibold transition ${
                selectedDate === tomorrowDate
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              Tomorrow
            </button>

            <button
              type="button"
              onClick={() => loadAppointments({ silent: true })}
              disabled={refreshing}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>

        {/* Feedback Banner */}
        {feedback && (
          <div
            className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
              feedback.type === 'error'
                ? 'border-rose-200 bg-rose-50 text-rose-800'
                : 'border-emerald-200 bg-emerald-50 text-emerald-800'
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

        {/* Filter Tabs & Search */}
        <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            {STATUS_TABS.map((tab) => {
              const isActive = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveTab(tab.key)}
                  className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-semibold transition ${
                    isActive
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs ${
                      isActive
                        ? 'bg-white/20 text-white'
                        : 'bg-white text-slate-700'
                    }`}
                  >
                    {tabCounts[tab.key] ?? 0}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search patient, reason, ref..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>
        </div>

        {/* Appointment Cards List */}
        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3, 4].map((item) => (
              <div
                key={item}
                className="h-28 animate-pulse rounded-2xl border border-slate-200 bg-white p-5"
              />
            ))}
          </div>
        ) : filteredAppointments.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
            <Calendar className="mx-auto h-11 w-11 text-slate-300" />
            <h3 className="mt-3 text-base font-semibold text-slate-800">
              No appointments found
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              {searchQuery
                ? 'Try clearing your search filter or switching status tabs.'
                : `No ${activeTab === 'all' ? '' : `${activeTab.replace('-', ' ')} `}appointments on ${formatDisplayDate(selectedDate)}.`}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredAppointments.map((appointment) => {
              const patient = appointment.patientId || {};
              const statusMeta = getStatusMeta(appointment.status);
              const queueEntry = queueEntriesByAppointment[String(appointment._id)];
              const canStartConsultation =
                isTodaySelected &&
                appointment.status === 'in-queue' &&
                queueEntry &&
                ['waiting', 'called'].includes(queueEntry.status);
              const isInProgress =
                appointment.status === 'in-progress' ||
                queueEntry?.status === 'in-progress';

              return (
                <div
                  key={appointment._id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-slate-300 hover:shadow-md"
                >
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                    {/* Left: Patient & Reason */}
                    <div className="flex items-start gap-4 min-w-0">
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-sm font-bold text-indigo-700">
                        {patient.profileImage ? (
                          <img
                            src={patient.profileImage}
                            alt={patient.name || 'Patient'}
                            className="h-12 w-12 rounded-full object-cover"
                          />
                        ) : (
                          getInitials(patient.name)
                        )}
                      </div>

                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-bold text-slate-900">
                            {patient.name || 'Unknown Patient'}
                          </h3>
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${statusMeta.badgeClass}`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`}
                            />
                            {statusMeta.label}
                          </span>
                          {(appointment.tokenNumber || queueEntry?.tokenNumber) && (
                            <span className="rounded-md bg-slate-900 px-2 py-0.5 text-xs font-semibold text-white">
                              Token #{appointment.tokenNumber || queueEntry?.tokenNumber}
                            </span>
                          )}
                          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium capitalize text-slate-600">
                            {appointment.appointmentType || 'scheduled'}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-600">
                          <span className="inline-flex items-center gap-1.5 font-medium text-slate-800">
                            <Clock className="h-4 w-4 text-indigo-500" />
                            {appointment.startTime
                              ? `${formatTime12h(appointment.startTime)}${
                                  appointment.endTime
                                    ? ` – ${formatTime12h(appointment.endTime)}`
                                    : ''
                                }`
                              : 'Walk-in Visit'}
                          </span>
                          {patient.phone && (
                            <span className="inline-flex items-center gap-1 text-slate-500">
                              <Phone className="h-3.5 w-3.5" />
                              {patient.phone}
                            </span>
                          )}
                          {appointment.referenceNumber && (
                            <span className="text-xs text-slate-400">
                              Ref: {appointment.referenceNumber}
                            </span>
                          )}
                        </div>

                        <p className="text-sm text-slate-600">
                          <span className="font-medium text-slate-700">Reason: </span>
                          {appointment.reason || 'General consultation'}
                        </p>
                      </div>
                    </div>

                    {/* Right: Status-based Actions */}
                    <div className="flex flex-wrap items-center gap-2.5 lg:shrink-0">
                      <button
                        type="button"
                        onClick={() => handleOpenDetails(appointment)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
                      >
                        <Eye className="h-4 w-4 text-slate-500" />
                        Check Details
                      </button>

                      {canStartConsultation && (
                        <button
                          type="button"
                          onClick={() => handleStartConsultation(appointment)}
                          disabled={startingAppointmentId === appointment._id}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60"
                        >
                          <Play className="h-4 w-4" />
                          {startingAppointmentId === appointment._id
                            ? 'Starting...'
                            : 'Start Consultation'}
                        </button>
                      )}

                      {isInProgress && (
                        <Link
                          to="/doctor/queue"
                          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700"
                        >
                          Open Active Consultation
                          <ArrowRight className="h-4 w-4" />
                        </Link>
                      )}

                      {isTodaySelected && appointment.status === 'confirmed' && (
                        <span className="rounded-xl border border-blue-100 bg-blue-50 px-3 py-2 text-xs font-medium text-blue-700">
                          Awaiting Check-In
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Appointment Details Modal */}
      {detailModalOpen && selectedAppointment && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Appointment Details
                </h2>
                <p className="text-xs text-slate-500">
                  {selectedAppointment.referenceNumber || selectedAppointment._id}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                aria-label="Close modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-5 p-6">
              {detailLoading ? (
                <div className="py-8 text-center text-sm text-slate-500">
                  Loading patient and appointment details...
                </div>
              ) : (
                <>
                  {/* Patient Info */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <div className="flex items-center gap-3.5">
                      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-indigo-100 text-sm font-bold text-indigo-700">
                        {getInitials(selectedAppointment.patientId?.name)}
                      </div>
                      <div>
                        <h3 className="font-bold text-slate-900">
                          {selectedAppointment.patientId?.name || 'Unknown Patient'}
                        </h3>
                        <p className="text-xs capitalize text-slate-500">
                          {selectedAppointment.patientId?.gender || 'Patient'}
                          {selectedAppointment.patientId?.dateOfBirth
                            ? ` • DOB: ${formatDisplayDate(selectedAppointment.patientId.dateOfBirth)}`
                            : ''}
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 grid grid-cols-1 gap-2.5 text-sm text-slate-600 sm:grid-cols-2">
                      <div className="flex items-center gap-2">
                        <Phone className="h-4 w-4 text-slate-400" />
                        <span>{selectedAppointment.patientId?.phone || 'Not provided'}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Mail className="h-4 w-4 text-slate-400" />
                        <span className="truncate">
                          {selectedAppointment.patientId?.email || 'Not provided'}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Droplets className="h-4 w-4 text-rose-400" />
                        <span>
                          Blood Group:{' '}
                          <strong className="text-slate-800">
                            {selectedAppointment.patientId?.bloodGroup || 'N/A'}
                          </strong>
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <User className="h-4 w-4 text-slate-400" />
                        <span className="capitalize">
                          Type: {selectedAppointment.appointmentType || 'scheduled'}
                        </span>
                      </div>
                      {selectedAppointment.patientId?.address && (
                        <div className="flex items-start gap-2 sm:col-span-2">
                          <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                          <span>{selectedAppointment.patientId.address}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Visit Details */}
                  <div className="grid grid-cols-2 gap-3 text-sm">
                    <div className="rounded-xl border border-slate-200 p-3">
                      <p className="text-xs text-slate-500">Date</p>
                      <p className="mt-0.5 font-semibold text-slate-900">
                        {formatDisplayDate(selectedAppointment.appointmentDate)}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 p-3">
                      <p className="text-xs text-slate-500">Time Slot</p>
                      <p className="mt-0.5 font-semibold text-slate-900">
                        {selectedAppointment.startTime
                          ? `${formatTime12h(selectedAppointment.startTime)}${
                              selectedAppointment.endTime
                                ? ` - ${formatTime12h(selectedAppointment.endTime)}`
                                : ''
                            }`
                          : 'Walk-in'}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 p-3">
                      <p className="text-xs text-slate-500">Status</p>
                      <p className="mt-1">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                            getStatusMeta(selectedAppointment.status).badgeClass
                          }`}
                        >
                          {getStatusMeta(selectedAppointment.status).label}
                        </span>
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 p-3">
                      <p className="text-xs text-slate-500">Payment</p>
                      <p className="mt-0.5 font-semibold capitalize text-slate-900">
                        {(selectedAppointment.paymentStatus || 'not-required').replace(/-/g, ' ')}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <div className="rounded-xl border border-slate-200 p-3.5">
                      <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                        <FileText className="h-3.5 w-3.5" />
                        Reason for Visit
                      </p>
                      <p className="mt-1.5 text-sm text-slate-800">
                        {selectedAppointment.reason || 'No reason specified'}
                      </p>
                    </div>

                    {selectedAppointment.notes && (
                      <div className="rounded-xl border border-slate-200 p-3.5">
                        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                          Clinical Notes
                        </p>
                        <p className="mt-1.5 whitespace-pre-line text-sm text-slate-800">
                          {selectedAppointment.notes}
                        </p>
                      </div>
                    )}

                    {selectedAppointment.cancellationReason && (
                      <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5">
                        <p className="text-xs font-semibold uppercase tracking-wider text-rose-700">
                          Cancellation Reason
                        </p>
                        <p className="mt-1 text-sm text-rose-800">
                          {selectedAppointment.cancellationReason}
                        </p>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-100 px-6 py-4">
              <button
                type="button"
                onClick={() => setDetailModalOpen(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
