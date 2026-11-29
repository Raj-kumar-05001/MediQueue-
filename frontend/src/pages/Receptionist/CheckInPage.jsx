import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  UserCheck,
  Search,
  Ticket,
  Clock,
  CalendarCheck,
  CheckCircle2,
  RefreshCw,
  Loader2,
  CreditCard,
  Phone,
  User,
  AlertCircle,
} from 'lucide-react';
import toast from 'react-hot-toast';

import DashboardLayout from '../../components/DashboardLayout';
import PaymentModal from '../../components/common/PaymentModal';
import { RECEPTIONIST_MENU_ITEMS } from './ReceptionistDashboard';
import appointmentService from '../../services/appointmentService';
import { checkInPatient } from '../../services/queueService';
import {
  formatDate,
  formatTime12h,
  formatCurrency,
  getDoctorName,
  getTodayDateInput,
} from '../../utils/formatters';

export default function CheckInPage() {
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [checkingInId, setCheckingInId] = useState(null);
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [selectedApptForPayment, setSelectedApptForPayment] = useState(null);

  const todayStr = useMemo(() => getTodayDateInput(), []);

  const loadTodayAppointments = useCallback(async () => {
    setLoading(true);
    try {
      const res = await appointmentService.getAppointments({
        date: todayStr,
        limit: 100,
      });
      setAppointments(Array.isArray(res?.data) ? res.data : []);
    } catch (err) {
      toast.error('Could not load today appointments');
    } finally {
      setLoading(false);
    }
  }, [todayStr]);

  useEffect(() => {
    loadTodayAppointments();
  }, [loadTodayAppointments]);

  const handleCheckIn = async (appointmentId) => {
    setCheckingInId(appointmentId);
    try {
      const res = await checkInPatient(appointmentId);
      const token = res?.data?.entry?.tokenNumber || res?.data?.tokenNumber || '';
      toast.success(`Check-in successful! Generated Token #${token}`);
      loadTodayAppointments();
    } catch (err) {
      toast.error(err?.response?.data?.message || err.message || 'Check-in failed');
    } finally {
      setCheckingInId(null);
    }
  };

  const filtered = useMemo(() => {
    return appointments.filter((appt) => {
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
  }, [appointments, searchQuery]);

  const pendingCheckIns = filtered.filter((a) => a.status === 'confirmed');
  const alreadyCheckedIn = filtered.filter((a) => ['checked-in', 'in-queue', 'in-progress', 'completed'].includes(a.status));

  return (
    <DashboardLayout
      title="Check-In Desk"
      subtitle="Verify patient arrival, issue atomic queue tokens, and collect fees."
      menuItems={RECEPTIONIST_MENU_ITEMS}
      actions={
        <button
          type="button"
          onClick={loadTodayAppointments}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 transition"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      }
    >
      <div className="space-y-6">
        {/* Search Bar */}
        <div className="rounded-3xl bg-white border border-slate-200/80 p-5 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="relative w-full sm:w-96">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by patient name, phone, or Ref ID..."
              className="w-full rounded-2xl border border-slate-200 pl-10 pr-4 py-2.5 text-xs focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
            />
          </div>

          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
            <span>Today's Total: <strong>{appointments.length}</strong></span>
            <span>•</span>
            <span className="text-amber-600">Pending: <strong>{pendingCheckIns.length}</strong></span>
            <span>•</span>
            <span className="text-emerald-600">Checked In: <strong>{alreadyCheckedIn.length}</strong></span>
          </div>
        </div>

        {/* Pending Check-Ins Section */}
        <div className="rounded-3xl bg-white border border-slate-200/80 p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Awaiting Check-In ({pendingCheckIns.length})
              </h3>
              <p className="text-xs text-slate-500">Verify identity and click Check-In to issue live queue token</p>
            </div>
          </div>

          {loading ? (
            <div className="py-12 flex justify-center text-slate-400">
              <Loader2 className="h-6 w-6 animate-spin text-teal-600" />
            </div>
          ) : pendingCheckIns.length === 0 ? (
            <div className="py-10 text-center text-slate-400 rounded-2xl bg-slate-50 border border-dashed border-slate-200">
              <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-500" />
              <p className="mt-2 text-xs font-semibold text-slate-700">No pending check-ins for today</p>
              <p className="text-[11px] text-slate-400">All arriving patients have received their queue tokens.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {pendingCheckIns.map((appt) => (
                <div
                  key={appt._id}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3 hover:border-teal-200 transition"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h4 className="text-sm font-bold text-slate-900">
                        {appt.patientId?.name || 'Walk-in Patient'}
                      </h4>
                      <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                        <Phone className="h-3 w-3 text-slate-400" /> {appt.patientId?.phone || 'No phone'}
                      </p>
                    </div>
                    <span className="font-mono text-xs font-bold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-lg">
                      {appt.referenceNumber || '—'}
                    </span>
                  </div>

                  <div className="p-2.5 rounded-xl bg-slate-50 text-xs space-y-1 border border-slate-100">
                    <div className="flex justify-between">
                      <span className="text-slate-500">Doctor:</span>
                      <span className="font-bold text-slate-800">{getDoctorName(appt.doctorId)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Scheduled Slot:</span>
                      <span className="font-semibold text-slate-700">
                        {formatTime12h(appt.startTime)} – {formatTime12h(appt.endTime)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Fee:</span>
                      <span className="font-extrabold text-teal-700">
                        {formatCurrency(appt.doctorId?.consultationFee || 0)}
                      </span>
                    </div>
                    <div className="flex justify-between items-center pt-1 border-t border-slate-200/50">
                      <span className="text-slate-500">Payment Status:</span>
                      <span className={`font-bold ${appt.paymentStatus === 'completed' ? 'text-emerald-600' : 'text-amber-600'}`}>
                        {appt.paymentStatus === 'completed' ? 'Paid' : 'Unpaid (Due)'}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    {appt.paymentStatus !== 'completed' ? (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedApptForPayment(appt);
                          setPaymentModalOpen(true);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-800 hover:bg-amber-100 transition"
                      >
                        <CreditCard className="h-3.5 w-3.5" />
                        Collect Fee
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-600">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Fee Paid
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={() => handleCheckIn(appt._id)}
                      disabled={checkingInId === appt._id}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-slate-800 transition disabled:opacity-50"
                    >
                      {checkingInId === appt._id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Ticket className="h-3.5 w-3.5" />
                      )}
                      Check In & Issue Token
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Collect Fee Modal */}
      <PaymentModal
        isOpen={paymentModalOpen}
        onClose={() => {
          setPaymentModalOpen(false);
          setSelectedApptForPayment(null);
        }}
        appointment={selectedApptForPayment}
        userRole="receptionist"
        onPaymentSuccess={() => {
          loadTodayAppointments();
        }}
      />
    </DashboardLayout>
  );
}
