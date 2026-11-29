import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  CalendarCheck,
  Search,
  Filter,
  CheckCircle2,
  Clock,
  Ticket,
  CreditCard,
  XCircle,
  RefreshCw,
  Loader2,
  Calendar,
  ChevronLeft,
  ChevronRight,
  User,
  AlertCircle,
} from 'lucide-react';
import toast from 'react-hot-toast';

import DashboardLayout from '../../components/DashboardLayout';
import PaymentModal from '../../components/common/PaymentModal';
import { RECEPTIONIST_MENU_ITEMS } from './ReceptionistDashboard';
import appointmentService from '../../services/appointmentService';
import { getDoctors } from '../../services/doctorService';
import { checkInPatient } from '../../services/queueService';
import {
  formatDate,
  formatTime12h,
  formatCurrency,
  getDoctorName,
  getTodayDateInput,
  shiftLocalDate,
} from '../../utils/formatters';

export default function ReceptionistAppointments() {
  const [appointments, setAppointments] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedDate, setSelectedDate] = useState(() => getTodayDateInput());
  const [selectedDoctorId, setSelectedDoctorId] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [checkingInId, setCheckingInId] = useState(null);
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [selectedPaymentAppt, setSelectedPaymentAppt] = useState(null);

  const todayStr = useMemo(() => getTodayDateInput(), []);
  const tomorrowStr = useMemo(() => shiftLocalDate(new Date(), 1), []);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = { limit: 100 };
      if (selectedDate) params.date = selectedDate;
      if (selectedDoctorId) params.doctorId = selectedDoctorId;

      const [apptsRes, docsRes] = await Promise.all([
        appointmentService.getAppointments(params),
        doctors.length === 0 ? getDoctors({ limit: 50 }) : Promise.resolve(null),
      ]);

      setAppointments(Array.isArray(apptsRes?.data) ? apptsRes.data : []);
      if (docsRes?.data) {
        setDoctors(Array.isArray(docsRes.data) ? docsRes.data : []);
      }
    } catch (err) {
      toast.error('Could not load appointments list');
    } finally {
      setLoading(false);
    }
  }, [selectedDate, selectedDoctorId, doctors.length]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCheckIn = async (appointmentId) => {
    setCheckingInId(appointmentId);
    try {
      const res = await checkInPatient(appointmentId);
      const token = res?.data?.entry?.tokenNumber || res?.data?.tokenNumber || '';
      toast.success(`Check-in complete! Token #${token}`);
      loadData();
    } catch (err) {
      toast.error(err?.response?.data?.message || err.message || 'Check-in failed');
    } finally {
      setCheckingInId(null);
    }
  };

  const filteredAppointments = useMemo(() => {
    return appointments.filter((appt) => {
      if (statusFilter !== 'all' && appt.status !== statusFilter) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const pName = (appt.patientId?.name || '').toLowerCase();
        const pPhone = (appt.patientId?.phone || '').toLowerCase();
        const ref = (appt.referenceNumber || '').toLowerCase();
        const dName = (appt.doctorId?.userId?.name || '').toLowerCase();
        return pName.includes(q) || pPhone.includes(q) || ref.includes(q) || dName.includes(q);
      }
      return true;
    });
  }, [appointments, statusFilter, searchQuery]);

  return (
    <DashboardLayout
      title="Appointments Desk"
      subtitle="View, check-in, and collect consultation fees for all clinic visits."
      menuItems={RECEPTIONIST_MENU_ITEMS}
      actions={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 transition"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      }
    >
      <div className="space-y-6">
        {/* Filters Bar */}
        <div className="rounded-3xl bg-white border border-slate-200/80 p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            {/* Quick date toggles */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedDate(todayStr)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                  selectedDate === todayStr
                    ? 'bg-teal-600 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:text-slate-900'
                }`}
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => setSelectedDate(tomorrowStr)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                  selectedDate === tomorrowStr
                    ? 'bg-teal-600 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:text-slate-900'
                }`}
              >
                Tomorrow
              </button>
              <button
                type="button"
                onClick={() => setSelectedDate('')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                  !selectedDate
                    ? 'bg-teal-600 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:text-slate-900'
                }`}
              >
                All Dates
              </button>

              <div className="relative flex items-center pl-2">
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs text-slate-700 focus:outline-none focus:border-teal-500"
                />
              </div>
            </div>

            {/* Search */}
            <div className="relative w-full sm:w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search patient, doctor, ref..."
                className="w-full rounded-xl border border-slate-200 pl-9 pr-3.5 py-1.5 text-xs focus:border-teal-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100">
            {/* Doctor Filter */}
            <select
              value={selectedDoctorId}
              onChange={(e) => setSelectedDoctorId(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs text-slate-700 focus:outline-none focus:border-teal-500"
            >
              <option value="">All Doctors</option>
              {doctors.map((d) => (
                <option key={d._id} value={d._id}>
                  {getDoctorName(d)} ({d.specialization})
                </option>
              ))}
            </select>

            {/* Status Filter */}
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
              {['all', 'confirmed', 'checked-in', 'completed', 'cancelled'].map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setStatusFilter(tab)}
                  className={`px-3 py-1 rounded-lg text-xs font-bold capitalize transition ${
                    statusFilter === tab
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Appointments Table */}
        <div className="rounded-3xl bg-white border border-slate-200/80 p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-900">
              Appointments ({filteredAppointments.length} found)
            </h3>
          </div>

          {loading ? (
            <div className="py-12 flex justify-center text-slate-400">
              <Loader2 className="h-6 w-6 animate-spin text-teal-600" />
            </div>
          ) : filteredAppointments.length === 0 ? (
            <div className="py-12 text-center text-slate-400">
              <CalendarCheck className="mx-auto h-10 w-10 text-slate-300" />
              <p className="mt-2 text-sm font-semibold text-slate-700">No appointments found</p>
              <p className="text-xs text-slate-400">Try adjusting your active date, doctor, or status filters.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-400 font-semibold">
                    <th className="pb-3">Patient</th>
                    <th className="pb-3">Doctor</th>
                    <th className="pb-3">Date & Slot</th>
                    <th className="pb-3">Ref #</th>
                    <th className="pb-3">Payment</th>
                    <th className="pb-3">Status</th>
                    <th className="pb-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredAppointments.map((appt) => {
                    const isToday = appt.appointmentDate?.startsWith(todayStr);
                    const canCheckIn = appt.status === 'confirmed';
                    const isPaid = appt.paymentStatus === 'completed';

                    return (
                      <tr key={appt._id} className="hover:bg-slate-50/60 transition">
                        <td className="py-3.5 pr-3">
                          <p className="font-bold text-slate-900">{appt.patientId?.name || 'Walk-in'}</p>
                          <p className="text-slate-400 text-[11px]">{appt.patientId?.phone || '—'}</p>
                        </td>
                        <td className="py-3.5 pr-3">
                          <p className="font-semibold text-slate-800">{getDoctorName(appt.doctorId)}</p>
                          <p className="text-slate-400 text-[11px]">{appt.doctorId?.specialization}</p>
                        </td>
                        <td className="py-3.5 pr-3">
                          <p className="font-bold text-slate-800">{formatDate(appt.appointmentDate)}</p>
                          <p className="text-slate-500 font-medium">
                            {formatTime12h(appt.startTime)} – {formatTime12h(appt.endTime)}
                          </p>
                        </td>
                        <td className="py-3.5 pr-3 font-mono font-bold text-slate-700">
                          {appt.referenceNumber || '—'}
                        </td>
                        <td className="py-3.5 pr-3">
                          <div className="flex items-center gap-1.5">
                            {isPaid ? (
                              <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                <CheckCircle2 className="h-3 w-3" /> Paid
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedPaymentAppt(appt);
                                  setPaymentModalOpen(true);
                                }}
                                className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100 transition"
                              >
                                <CreditCard className="h-3 w-3" /> Collect {formatCurrency(appt.doctorId?.consultationFee || 0)}
                              </button>
                            )}
                          </div>
                        </td>
                        <td className="py-3.5 pr-3">
                          <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold capitalize ${
                            appt.status === 'confirmed'
                              ? 'bg-blue-50 text-blue-700 border border-blue-200'
                              : appt.status === 'checked-in'
                              ? 'bg-purple-50 text-purple-700 border border-purple-200'
                              : appt.status === 'completed'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-slate-100 text-slate-600'
                          }`}>
                            {appt.status}
                          </span>
                        </td>
                        <td className="py-3.5 text-right space-x-1.5">
                          {canCheckIn && (
                            <button
                              type="button"
                              onClick={() => handleCheckIn(appt._id)}
                              disabled={checkingInId === appt._id}
                              className="inline-flex items-center gap-1 rounded-xl bg-slate-900 text-white px-2.5 py-1 text-xs font-bold hover:bg-slate-800 transition disabled:opacity-50"
                            >
                              {checkingInId === appt._id ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <Ticket className="h-3 w-3" />
                              )}
                              Check In
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Collect Fee Modal */}
      <PaymentModal
        isOpen={paymentModalOpen}
        onClose={() => {
          setPaymentModalOpen(false);
          setSelectedPaymentAppt(null);
        }}
        appointment={selectedPaymentAppt}
        userRole="receptionist"
        onPaymentSuccess={() => {
          loadData();
        }}
      />
    </DashboardLayout>
  );
}
