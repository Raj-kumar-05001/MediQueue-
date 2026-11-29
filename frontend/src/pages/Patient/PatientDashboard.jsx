import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  CalendarCheck,
  Calendar,
  Clock,
  Stethoscope,
  Activity,
  UserCheck,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  RefreshCw,
  XCircle,
  Users,
  MapPin,
  CreditCard,
  ChevronRight,
  Loader2,
} from 'lucide-react';
import toast from 'react-hot-toast';

import DashboardLayout from '../../components/DashboardLayout';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../hooks/useSocket';
import appointmentService from '../../services/appointmentService';
import queueService from '../../services/queueService';
import {
  formatDate,
  formatTime12h,
  getDoctorName,
  getTodayDateInput,
  formatCurrency,
} from '../../utils/formatters';

export const PATIENT_MENU_ITEMS = [
  { label: 'Dashboard', path: '/patient/dashboard', icon: LayoutDashboard, end: true },
  { label: 'Find Doctors', path: '/doctors', icon: Stethoscope },
  { label: 'My Appointments', path: '/patient/appointments', icon: CalendarCheck },
  { label: 'Live Queue', path: '/patient/queue-status', icon: Activity },
  { label: 'My Profile', path: '/patient/profile', icon: Users },
  { label: 'Payments', path: '/patient/payments', icon: CreditCard },
];

export default function PatientDashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { socket, isConnected } = useSocket();

  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [queueStatus, setQueueStatus] = useState(null);
  const [loadingQueue, setLoadingQueue] = useState(true);
  const [cancellingId, setCancellingId] = useState(null);
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelling, setCancelling] = useState(false);

  const todayStr = useMemo(() => getTodayDateInput(), []);

  // Fetch patient appointments
  const fetchAppointments = useCallback(async () => {
    try {
      const res = await appointmentService.getMyAppointments({ limit: 20 });
      const list = Array.isArray(res?.data) ? res.data : [];
      setAppointments(list);
    } catch (err) {
      console.error('Failed to load appointments:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  // Fetch current live queue status
  const fetchQueueStatus = useCallback(async () => {
    try {
      const res = await queueService.getQueueStatus();
      setQueueStatus(res?.data || null);
    } catch (err) {
      // 404 just means no active check-in today
      setQueueStatus(null);
    } finally {
      setLoadingQueue(false);
    }
  }, []);

  const refreshAll = useCallback(() => {
    setLoading(true);
    fetchAppointments();
    fetchQueueStatus();
  }, [fetchAppointments, fetchQueueStatus]);

  useEffect(() => {
    fetchAppointments();
    fetchQueueStatus();
  }, [fetchAppointments, fetchQueueStatus]);

  // Listen to Socket.IO events for live auto-refresh
  useEffect(() => {
    if (!socket) return;

    const handleUpdate = () => {
      fetchAppointments();
      fetchQueueStatus();
    };

    socket.on('appointment:booked', handleUpdate);
    socket.on('queue:updated', handleUpdate);
    socket.on('queue:patientCalled', handleUpdate);
    socket.on('queue:positionUpdate', handleUpdate);

    return () => {
      socket.off('appointment:booked', handleUpdate);
      socket.off('queue:updated', handleUpdate);
      socket.off('queue:patientCalled', handleUpdate);
      socket.off('queue:positionUpdate', handleUpdate);
    };
  }, [socket, fetchAppointments, fetchQueueStatus]);

  // Derived appointments
  const { upcomingAppointments, pastAppointments, nextAppointment } = useMemo(() => {
    const active = [];
    const past = [];

    for (const appt of appointments) {
      const isPastOrComplete =
        appt.status === 'completed' ||
        appt.status === 'cancelled' ||
        appt.status === 'no-show';

      if (isPastOrComplete) {
        past.push(appt);
      } else {
        active.push(appt);
      }
    }

    // Sort upcoming by appointmentDate + startTime ascending
    active.sort((a, b) => {
      const dateA = new Date(a.appointmentDate).getTime();
      const dateB = new Date(b.appointmentDate).getTime();
      if (dateA !== dateB) return dateA - dateB;
      return (a.startTime || '').localeCompare(b.startTime || '');
    });

    return {
      upcomingAppointments: active,
      pastAppointments: past,
      nextAppointment: active[0] || null,
    };
  }, [appointments]);

  const handleCancelClick = (apptId) => {
    setCancellingId(apptId);
    setCancelReason('');
    setCancelModalOpen(true);
  };

  const handleConfirmCancel = async () => {
    if (!cancellingId) return;
    setCancelling(true);
    try {
      await appointmentService.cancelAppointment(cancellingId, cancelReason || 'Cancelled by patient');
      toast.success('Appointment cancelled successfully');
      setCancelModalOpen(false);
      setCancellingId(null);
      fetchAppointments();
      fetchQueueStatus();
    } catch (err) {
      toast.error(err?.response?.data?.message || err.message || 'Could not cancel appointment');
    } finally {
      setCancelling(false);
    }
  };

  const getStatusBadge = (status) => {
    switch (status) {
      case 'confirmed':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 border border-blue-200 px-2.5 py-0.5 text-xs font-semibold text-blue-700">
            <CalendarCheck className="h-3 w-3" /> Confirmed
          </span>
        );
      case 'checked-in':
      case 'in-queue':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-purple-50 border border-purple-200 px-2.5 py-0.5 text-xs font-semibold text-purple-700">
            <Activity className="h-3 w-3" /> In Queue
          </span>
        );
      case 'in-progress':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-xs font-semibold text-amber-800 animate-pulse">
            <Clock className="h-3 w-3" /> In Consultation
          </span>
        );
      case 'completed':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
            <CheckCircle2 className="h-3 w-3" /> Completed
          </span>
        );
      case 'cancelled':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 border border-rose-200 px-2.5 py-0.5 text-xs font-semibold text-rose-700">
            <XCircle className="h-3 w-3" /> Cancelled
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
            {status}
          </span>
        );
    }
  };

  return (
    <DashboardLayout
      title={`Welcome, ${user?.name || 'Patient'}`}
      subtitle="Track your bookings, live clinic queues, and visit history."
      menuItems={PATIENT_MENU_ITEMS}
      actions={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={refreshAll}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 transition-colors"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <Link
            to="/doctors"
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-teal-700 transition-colors"
          >
            <Stethoscope className="h-3.5 w-3.5" />
            Book Appointment
          </Link>
        </div>
      }
    >
      <div className="space-y-6">
        {/* Top Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-2xl bg-white border border-slate-200/80 p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">Upcoming Visits</span>
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                <CalendarCheck className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-3 text-2xl font-extrabold text-slate-900">
              {upcomingAppointments.length}
            </p>
            <p className="mt-1 text-xs text-slate-500">Scheduled consultations</p>
          </div>

          <div className="rounded-2xl bg-white border border-slate-200/80 p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">Completed Visits</span>
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                <CheckCircle2 className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-3 text-2xl font-extrabold text-slate-900">
              {pastAppointments.filter((a) => a.status === 'completed').length}
            </p>
            <p className="mt-1 text-xs text-slate-500">Finished consultations</p>
          </div>

          <div className="rounded-2xl bg-white border border-slate-200/80 p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">Today's Queue</span>
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-purple-50 text-purple-600">
                <Activity className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-3 text-2xl font-extrabold text-slate-900">
              {queueStatus?.tokenNumber ? `#${queueStatus.tokenNumber}` : '—'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {queueStatus ? `Position ${queueStatus.position || 1}` : 'No active queue token'}
            </p>
          </div>

          <div className="rounded-2xl bg-white border border-slate-200/80 p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">Total Bookings</span>
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-teal-50 text-teal-600">
                <Calendar className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-3 text-2xl font-extrabold text-slate-900">
              {appointments.length}
            </p>
            <p className="mt-1 text-xs text-slate-500">Lifetime clinic records</p>
          </div>
        </div>

        {/* Live Queue Banner if patient is checked in */}
        {queueStatus && (
          <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-purple-700 via-indigo-700 to-blue-700 p-6 sm:p-7 text-white shadow-medical-md">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="space-y-2">
                <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-bold uppercase tracking-wider backdrop-blur-sm">
                  <span className="h-2 w-2 rounded-full bg-emerald-400 animate-ping" />
                  Live Queue Active
                </div>
                <h3 className="text-xl sm:text-2xl font-extrabold tracking-tight">
                  You are in the queue for{' '}
                  {queueStatus.doctor?.name || queueStatus.doctor?.userId?.name || 'your Doctor'}
                </h3>
                <p className="text-sm text-purple-100">
                  Room / Specialty: {queueStatus.doctor?.specialization || 'Consultation Room'}
                </p>
              </div>

              <div className="flex items-center gap-4 bg-white/10 rounded-2xl p-4 backdrop-blur-md">
                <div className="text-center px-4 border-r border-white/20">
                  <p className="text-xs uppercase text-purple-200 font-semibold">Your Token</p>
                  <p className="text-3xl sm:text-4xl font-extrabold text-white mt-0.5">
                    #{queueStatus.tokenNumber}
                  </p>
                </div>
                <div className="text-center px-3 border-r border-white/20">
                  <p className="text-xs uppercase text-purple-200 font-semibold">Now Serving</p>
                  <p className="text-2xl sm:text-3xl font-extrabold text-amber-300 mt-0.5">
                    {queueStatus.currentToken ? `#${queueStatus.currentToken}` : '—'}
                  </p>
                </div>
                <div className="text-center px-3">
                  <p className="text-xs uppercase text-purple-200 font-semibold">Ahead of you</p>
                  <p className="text-2xl sm:text-3xl font-extrabold text-white mt-0.5">
                    {Math.max(0, (queueStatus.position || 1) - 1)}
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-5 pt-4 border-t border-white/15 flex flex-wrap items-center justify-between gap-3 text-xs text-purple-100">
              <span>Status: <strong className="capitalize text-white">{queueStatus.status || 'Waiting'}</strong></span>
              <Link
                to="/patient/queue-status"
                className="inline-flex items-center gap-1 font-bold text-white underline hover:text-amber-200 transition-colors"
              >
                Open Full Screen Live Tracker →
              </Link>
            </div>
          </div>
        )}

        {/* Next Appointment Card (if available) */}
        {nextAppointment && (
          <div className="rounded-3xl bg-white border border-blue-100 p-6 sm:p-7 shadow-medical-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-100">
              <div className="flex items-center gap-3.5">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-600 font-extrabold text-lg">
                  {nextAppointment.doctorId?.userId?.name
                    ? nextAppointment.doctorId.userId.name.slice(0, 2).toUpperCase()
                    : 'DR'}
                </div>
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-blue-600">
                    Next Upcoming Consultation
                  </span>
                  <h3 className="text-lg sm:text-xl font-extrabold text-slate-900 mt-0.5">
                    {getDoctorName(nextAppointment.doctorId)}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {nextAppointment.doctorId?.specialization || 'Specialist'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {getStatusBadge(nextAppointment.status)}
              </div>
            </div>

            <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="rounded-xl bg-slate-50 p-3">
                <span className="text-xs text-slate-400 font-medium flex items-center gap-1">
                  <Calendar className="h-3 w-3 text-slate-500" /> Date
                </span>
                <p className="text-sm font-bold text-slate-800 mt-1">
                  {formatDate(nextAppointment.appointmentDate)}
                </p>
              </div>

              <div className="rounded-xl bg-slate-50 p-3">
                <span className="text-xs text-slate-400 font-medium flex items-center gap-1">
                  <Clock className="h-3 w-3 text-slate-500" /> Time Slot
                </span>
                <p className="text-sm font-bold text-slate-800 mt-1">
                  {formatTime12h(nextAppointment.startTime)} – {formatTime12h(nextAppointment.endTime)}
                </p>
              </div>

              <div className="rounded-xl bg-slate-50 p-3">
                <span className="text-xs text-slate-400 font-medium">Reference</span>
                <p className="text-sm font-bold text-slate-800 mt-1 font-mono">
                  {nextAppointment.referenceNumber || '—'}
                </p>
              </div>

              <div className="rounded-xl bg-slate-50 p-3">
                <span className="text-xs text-slate-400 font-medium">Fee</span>
                <p className="text-sm font-bold text-slate-800 mt-1">
                  {formatCurrency(nextAppointment.doctorId?.consultationFee || 0)}
                </p>
              </div>
            </div>

            {nextAppointment.reason && (
              <p className="mt-4 text-xs text-slate-600 bg-slate-50 rounded-xl p-3 border border-slate-100">
                <strong className="text-slate-700">Reason for visit:</strong> {nextAppointment.reason}
              </p>
            )}

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-100 text-xs">
              <Link
                to={`/doctors/${nextAppointment.doctorId?._id}`}
                className="font-semibold text-blue-600 hover:text-blue-700"
              >
                View Doctor Details & Schedule →
              </Link>
              {['pending', 'confirmed'].includes(nextAppointment.status) && (
                <button
                  type="button"
                  onClick={() => handleCancelClick(nextAppointment._id)}
                  className="rounded-lg border border-rose-200 px-3 py-1.5 font-semibold text-rose-600 hover:bg-rose-50 transition-colors"
                >
                  Cancel Appointment
                </button>
              )}
            </div>
          </div>
        )}

        {/* All Upcoming Appointments Table */}
        <div className="rounded-3xl bg-white border border-slate-200/80 p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div>
              <h3 className="text-base font-bold text-slate-900">Your Upcoming Appointments</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Active scheduled visits waiting for clinic arrival or consultation
              </p>
            </div>
            <Link
              to="/doctors"
              className="text-xs font-bold text-teal-600 hover:text-teal-700 flex items-center gap-1"
            >
              + Book Another
            </Link>
          </div>

          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center text-slate-400">
              <Loader2 className="h-6 w-6 animate-spin text-teal-600" />
              <p className="mt-2 text-xs font-medium">Loading appointments...</p>
            </div>
          ) : upcomingAppointments.length === 0 ? (
            <div className="py-10 text-center">
              <CalendarCheck className="mx-auto h-10 w-10 text-slate-300" />
              <p className="mt-2 text-sm font-semibold text-slate-700">No upcoming appointments</p>
              <p className="text-xs text-slate-400 mt-0.5">
                You do not have any pending or confirmed bookings.
              </p>
              <Link
                to="/doctors"
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-bold text-white hover:bg-teal-700 transition-colors"
              >
                Find a Doctor & Book Now
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {upcomingAppointments.map((appt) => (
                <div
                  key={appt._id}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/50 rounded-xl px-2 transition-colors"
                >
                  <div className="flex items-start sm:items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700 font-bold text-xs">
                      {appt.doctorId?.userId?.name
                        ? appt.doctorId.userId.name.slice(0, 2).toUpperCase()
                        : 'DR'}
                    </div>
                    <div>
                      <p className="text-sm font-bold text-slate-900">
                        {getDoctorName(appt.doctorId)}
                      </p>
                      <p className="text-xs text-slate-500">
                        {appt.doctorId?.specialization} • Ref: {appt.referenceNumber || '—'}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 pl-13 sm:pl-0">
                    <div className="text-left sm:text-right">
                      <p className="text-xs font-bold text-slate-800">
                        {formatDate(appt.appointmentDate)}
                      </p>
                      <p className="text-xs text-slate-500">
                        {formatTime12h(appt.startTime)}
                      </p>
                    </div>
                    {getStatusBadge(appt.status)}
                    {['pending', 'confirmed'].includes(appt.status) && (
                      <button
                        type="button"
                        onClick={() => handleCancelClick(appt._id)}
                        className="text-xs font-semibold text-rose-600 hover:text-rose-700 px-2 py-1 rounded hover:bg-rose-50"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Past Appointments / Visit History */}
        {pastAppointments.length > 0 && (
          <div className="rounded-3xl bg-white border border-slate-200/80 p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-slate-900">Recent Visit History</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Completed consultations and cancelled appointments
                </p>
              </div>
            </div>

            <div className="divide-y divide-slate-100">
              {pastAppointments.slice(0, 5).map((appt) => (
                <div
                  key={appt._id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <span className="font-bold text-slate-800">
                      {getDoctorName(appt.doctorId)}
                    </span>
                    <span className="text-slate-500"> ({appt.doctorId?.specialization})</span>
                    <p className="text-slate-400 mt-0.5 font-mono">
                      Ref: {appt.referenceNumber || '—'}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-slate-600 font-medium">
                      {formatDate(appt.appointmentDate)} at {formatTime12h(appt.startTime)}
                    </span>
                    {getStatusBadge(appt.status)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Cancel Appointment Modal */}
      {cancelModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-xl space-y-4">
            <div className="flex items-center gap-3 text-rose-600">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-50">
                <XCircle className="h-5 w-5" />
              </span>
              <div>
                <h3 className="text-base font-bold text-slate-900">Cancel Appointment</h3>
                <p className="text-xs text-slate-500">This will release your reserved slot.</p>
              </div>
            </div>

            <div>
              <label htmlFor="cancel-reason" className="block text-xs font-semibold text-slate-700 mb-1">
                Reason for cancellation (optional):
              </label>
              <textarea
                id="cancel-reason"
                rows={3}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="e.g. Schedule conflict, feeling better..."
                className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setCancelModalOpen(false)}
                disabled={cancelling}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                Keep Appointment
              </button>
              <button
                type="button"
                onClick={handleConfirmCancel}
                disabled={cancelling}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50"
              >
                {cancelling && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Confirm Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
