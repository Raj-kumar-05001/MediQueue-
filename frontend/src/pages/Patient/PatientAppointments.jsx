import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarCheck,
  Calendar,
  Clock,
  Stethoscope,
  Activity,
  CheckCircle2,
  XCircle,
  RefreshCw,
  Search,
  Filter,
  Loader2,
} from 'lucide-react';
import toast from 'react-hot-toast';

import DashboardLayout from '../../components/DashboardLayout';
import { PATIENT_MENU_ITEMS } from './PatientDashboard';
import PaymentModal from '../../components/common/PaymentModal';
import appointmentService from '../../services/appointmentService';
import {
  formatDate,
  formatTime12h,
  getDoctorName,
  formatCurrency,
} from '../../utils/formatters';

export default function PatientAppointments() {
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [cancellingId, setCancellingId] = useState(null);
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [selectedPaymentAppt, setSelectedPaymentAppt] = useState(null);

  const fetchAppointments = useCallback(async () => {
    setLoading(true);
    try {
      const res = await appointmentService.getMyAppointments({ limit: 50 });
      setAppointments(Array.isArray(res?.data) ? res.data : []);
    } catch (err) {
      toast.error('Could not load appointment records');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAppointments();
  }, [fetchAppointments]);

  const filteredAppointments = useMemo(() => {
    return appointments.filter((appt) => {
      if (statusFilter === 'upcoming') {
        if (['completed', 'cancelled', 'no-show'].includes(appt.status)) return false;
      } else if (statusFilter === 'completed') {
        if (appt.status !== 'completed') return false;
      } else if (statusFilter === 'cancelled') {
        if (appt.status !== 'cancelled' && appt.status !== 'no-show') return false;
      }

      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const docName = (appt.doctorId?.userId?.name || '').toLowerCase();
        const specialty = (appt.doctorId?.specialization || '').toLowerCase();
        const ref = (appt.referenceNumber || '').toLowerCase();
        return docName.includes(query) || specialty.includes(query) || ref.includes(query);
      }

      return true;
    });
  }, [appointments, statusFilter, searchQuery]);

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
            <Clock className="h-3 w-3" /> In Progress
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
      title="My Appointments"
      subtitle="View all your past and upcoming clinic consultations."
      menuItems={PATIENT_MENU_ITEMS}
      actions={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={fetchAppointments}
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
            Book New
          </Link>
        </div>
      }
    >
      <div className="space-y-6">
        {/* Filter bar */}
        <div className="rounded-2xl bg-white border border-slate-200/80 p-4 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl w-full sm:w-auto">
            {['all', 'upcoming', 'completed', 'cancelled'].map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setStatusFilter(tab)}
                className={`flex-1 sm:flex-none px-3.5 py-1.5 rounded-lg text-xs font-bold capitalize transition-colors ${
                  statusFilter === tab
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search doctor or ref..."
              className="w-full rounded-xl border border-slate-200 pl-9 pr-3.5 py-1.5 text-xs focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
            />
          </div>
        </div>

        {/* Appointment Cards Grid */}
        {loading ? (
          <div className="py-16 flex flex-col items-center justify-center text-slate-400">
            <Loader2 className="h-7 w-7 animate-spin text-teal-600" />
            <p className="mt-2 text-xs font-medium">Loading appointments...</p>
          </div>
        ) : filteredAppointments.length === 0 ? (
          <div className="rounded-3xl bg-white border border-slate-200/80 p-12 text-center shadow-sm">
            <CalendarCheck className="mx-auto h-12 w-12 text-slate-300" />
            <h4 className="mt-3 text-base font-bold text-slate-800">No appointments found</h4>
            <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
              {searchQuery || statusFilter !== 'all'
                ? 'No appointments match your active search or filter criteria.'
                : 'You have not booked any appointments yet.'}
            </p>
            <Link
              to="/doctors"
              className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-teal-700 transition-colors"
            >
              Browse Specialists & Book
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredAppointments.map((appt) => {
              const canCancel = ['pending', 'confirmed'].includes(appt.status);

              return (
                <div
                  key={appt._id}
                  className="rounded-2xl bg-white border border-slate-200/80 p-5 shadow-sm space-y-3.5 hover:border-blue-200 transition-colors"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700 font-extrabold text-sm">
                        {appt.doctorId?.userId?.name
                          ? appt.doctorId.userId.name.slice(0, 2).toUpperCase()
                          : 'DR'}
                      </div>
                      <div>
                        <h4 className="text-sm font-extrabold text-slate-900">
                          {getDoctorName(appt.doctorId)}
                        </h4>
                        <p className="text-xs text-slate-500">
                          {appt.doctorId?.specialization || 'Specialist'}
                        </p>
                      </div>
                    </div>
                    {getStatusBadge(appt.status)}
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 p-3 rounded-xl border border-slate-100">
                    <div>
                      <span className="text-slate-400 font-medium">Date & Time</span>
                      <p className="font-bold text-slate-800 mt-0.5">
                        {formatDate(appt.appointmentDate)}
                      </p>
                      <p className="text-slate-600 font-medium">
                        {formatTime12h(appt.startTime)} – {formatTime12h(appt.endTime)}
                      </p>
                    </div>
                    <div>
                      <span className="text-slate-400 font-medium">Booking Ref</span>
                      <p className="font-mono font-bold text-slate-800 mt-0.5">
                        {appt.referenceNumber || '—'}
                      </p>
                      <p className="text-slate-600 font-medium">
                        Fee: {formatCurrency(appt.doctorId?.consultationFee || 0)}
                      </p>
                    </div>
                  </div>

                  {appt.reason && (
                    <p className="text-xs text-slate-600 bg-slate-50/70 p-2.5 rounded-lg">
                      <strong className="text-slate-700">Reason:</strong> {appt.reason}
                    </p>
                  )}

                  <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
                    <Link
                      to={`/doctors/${appt.doctorId?._id}`}
                      className="font-bold text-blue-600 hover:text-blue-700"
                    >
                      Doctor Profile →
                    </Link>

                    <div className="flex items-center gap-2">
                      {appt.status !== 'cancelled' && appt.paymentStatus !== 'completed' && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedPaymentAppt(appt);
                            setPaymentModalOpen(true);
                          }}
                          className="font-bold text-teal-700 bg-teal-50 hover:bg-teal-100 border border-teal-200 px-3 py-1 rounded-xl transition"
                        >
                          Pay {formatCurrency(appt.doctorId?.consultationFee || 0)}
                        </button>
                      )}
                      {canCancel && (
                        <button
                          type="button"
                          onClick={() => handleCancelClick(appt._id)}
                          className="font-semibold text-rose-600 hover:text-rose-700 px-2 py-1 rounded hover:bg-rose-50"
                        >
                          Cancel Booking
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Pay Modal */}
      <PaymentModal
        isOpen={paymentModalOpen}
        onClose={() => {
          setPaymentModalOpen(false);
          setSelectedPaymentAppt(null);
        }}
        appointment={selectedPaymentAppt}
        userRole="patient"
        onPaymentSuccess={() => {
          fetchAppointments();
        }}
      />
          </div>
        )}
      </div>

      {/* Cancel Modal */}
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
              <label htmlFor="cancel-reason-input" className="block text-xs font-semibold text-slate-700 mb-1">
                Reason for cancellation (optional):
              </label>
              <textarea
                id="cancel-reason-input"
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
                Keep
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
