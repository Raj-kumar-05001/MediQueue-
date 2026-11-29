import React, { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  CalendarCheck,
  UserCheck,
  Activity,
  UserPlus,
  Users,
  RefreshCw,
  Search,
  CheckCircle2,
  Clock,
  CreditCard,
  ChevronRight,
  Stethoscope,
  Ticket,
  AlertCircle,
  Loader2,
  DollarSign,
} from 'lucide-react';
import toast from 'react-hot-toast';

import DashboardLayout from '../../components/DashboardLayout';
import PaymentModal from '../../components/common/PaymentModal';
import { useSocket } from '../../hooks/useSocket';
import { getReceptionistStats } from '../../services/dashboardService';
import { checkInPatient } from '../../services/queueService';
import {
  formatDate,
  formatTime12h,
  formatCurrency,
  getDoctorName,
  getInitials,
} from '../../utils/formatters';

export const RECEPTIONIST_MENU_ITEMS = [
  { label: 'Dashboard', path: '/receptionist/dashboard', icon: LayoutDashboard, end: true },
  { label: 'Check-In Desk', path: '/receptionist/check-in', icon: UserCheck },
  { label: 'Live Queue', path: '/receptionist/queue', icon: Activity },
  { label: 'Appointments', path: '/receptionist/appointments', icon: CalendarCheck },
  { label: 'Walk-In Registration', path: '/receptionist/walk-in', icon: UserPlus },
  { label: 'Patients Directory', path: '/receptionist/patients', icon: Users },
];

export default function ReceptionistDashboard() {
  const navigate = useNavigate();
  const { socket } = useSocket();

  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [checkingInId, setCheckingInId] = useState(null);
  const [selectedApptForPayment, setSelectedApptForPayment] = useState(null);
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);

  const fetchStats = useCallback(async () => {
    try {
      const res = await getReceptionistStats();
      setStats(res?.data || null);
    } catch (err) {
      toast.error('Could not load receptionist dashboard metrics');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  // Real-time updates
  useEffect(() => {
    if (!socket) return;
    socket.emit('joinDashboard');
    const refresh = () => fetchStats();

    socket.on('queue:updated', refresh);
    socket.on('queue:newCheckIn', refresh);
    socket.on('appointment:booked', refresh);
    socket.on('payment:updated', refresh);

    return () => {
      socket.off('queue:updated', refresh);
      socket.off('queue:newCheckIn', refresh);
      socket.off('appointment:booked', refresh);
      socket.off('payment:updated', refresh);
    };
  }, [socket, fetchStats]);

  const handleQuickCheckIn = async (appointmentId) => {
    setCheckingInId(appointmentId);
    try {
      const res = await checkInPatient(appointmentId);
      const token = res?.data?.entry?.tokenNumber || res?.data?.tokenNumber || '';
      toast.success(`Patient checked in! Issued Token #${token}`);
      fetchStats();
    } catch (err) {
      toast.error(err?.response?.data?.message || err.message || 'Check-in failed');
    } finally {
      setCheckingInId(null);
    }
  };

  const pendingList = stats?.pendingCheckIns?.list || [];
  const activeQueues = stats?.activeQueues || [];
  const recentCheckIns = stats?.recentCheckIns || [];

  return (
    <DashboardLayout
      title="Reception Desk"
      subtitle="Today's clinic traffic, patient check-ins, and queue monitoring."
      menuItems={RECEPTIONIST_MENU_ITEMS}
      actions={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={fetchStats}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 transition"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <Link
            to="/receptionist/walk-in"
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-teal-700 transition"
          >
            <UserPlus className="h-3.5 w-3.5" />
            New Walk-In
          </Link>
          <Link
            to="/receptionist/check-in"
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-slate-800 transition"
          >
            <UserCheck className="h-3.5 w-3.5" />
            Check-In Desk
          </Link>
        </div>
      }
    >
      <div className="space-y-6">
        {/* KPI Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-2xl bg-white border border-slate-200/80 p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">Today's Total Visits</span>
              <span className="p-2.5 rounded-xl bg-blue-50 text-blue-600">
                <CalendarCheck className="h-5 w-5" />
              </span>
            </div>
            <p className="mt-2 text-3xl font-extrabold text-slate-900">
              {stats?.todayAppointments?.count || 0}
            </p>
            <p className="text-xs text-slate-400 mt-1">Confirmed & walk-in visits</p>
          </div>

          <div className="rounded-2xl bg-white border border-slate-200/80 p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">Pending Check-Ins</span>
              <span className="p-2.5 rounded-xl bg-amber-50 text-amber-600">
                <Clock className="h-5 w-5" />
              </span>
            </div>
            <p className="mt-2 text-3xl font-extrabold text-amber-600">
              {stats?.pendingCheckIns?.count || 0}
            </p>
            <p className="text-xs text-slate-400 mt-1">Awaiting arrival at desk</p>
          </div>

          <div className="rounded-2xl bg-white border border-slate-200/80 p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">Active Live Queues</span>
              <span className="p-2.5 rounded-xl bg-purple-50 text-purple-600">
                <Activity className="h-5 w-5" />
              </span>
            </div>
            <p className="mt-2 text-3xl font-extrabold text-purple-600">
              {stats?.activeQueuesCount || activeQueues.length || 0}
            </p>
            <p className="text-xs text-slate-400 mt-1">Doctors actively consulting</p>
          </div>

          <div className="rounded-2xl bg-white border border-slate-200/80 p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">Recent Check-Ins</span>
              <span className="p-2.5 rounded-xl bg-emerald-50 text-emerald-600">
                <Ticket className="h-5 w-5" />
              </span>
            </div>
            <p className="mt-2 text-3xl font-extrabold text-emerald-600">
              {recentCheckIns.length}
            </p>
            <p className="text-xs text-slate-400 mt-1">Tokens issued today</p>
          </div>
        </div>

        {/* Main Grid: Pending Check-ins & Active Queues */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Pending Check-Ins Table */}
          <div className="lg:col-span-7 rounded-3xl bg-white border border-slate-200/80 p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">Arriving Patients (Pending Check-In)</h3>
                <p className="text-xs text-slate-500">Click Check-in to issue sequential token & collect fee</p>
              </div>
              <Link
                to="/receptionist/check-in"
                className="text-xs font-bold text-teal-600 hover:text-teal-700 flex items-center gap-1"
              >
                Full Check-In Desk <ChevronRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {loading ? (
              <div className="py-12 flex justify-center text-slate-400">
                <Loader2 className="h-6 w-6 animate-spin text-teal-600" />
              </div>
            ) : pendingList.length === 0 ? (
              <div className="py-10 text-center text-slate-400 rounded-2xl bg-slate-50 border border-dashed border-slate-200">
                <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-500" />
                <p className="mt-2 text-xs font-semibold text-slate-700">All arriving patients checked in</p>
                <p className="text-[11px] text-slate-400">No scheduled patients are currently waiting at the desk.</p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {pendingList.map((appt) => (
                  <div
                    key={appt._id}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900 text-sm">
                          {appt.patientId?.name || 'Walk-in Patient'}
                        </span>
                        <span className="font-mono text-[11px] text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded">
                          {appt.referenceNumber || 'REF'}
                        </span>
                      </div>
                      <p className="text-slate-500 mt-0.5">
                        {getDoctorName(appt.doctorId)} • Slot: {formatTime12h(appt.startTime)}
                      </p>
                      <p className="text-slate-400 text-[11px]">
                        Fee: {formatCurrency(appt.doctorId?.consultationFee || 0)} • Status:{' '}
                        <span className={appt.paymentStatus === 'completed' ? 'text-emerald-600 font-bold' : 'text-amber-600 font-bold'}>
                          {appt.paymentStatus === 'completed' ? 'Paid' : 'Unpaid'}
                        </span>
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      {appt.paymentStatus !== 'completed' && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedApptForPayment(appt);
                            setPaymentModalOpen(true);
                          }}
                          className="inline-flex items-center gap-1 rounded-xl bg-amber-50 text-amber-700 border border-amber-200 px-2.5 py-1.5 font-bold text-xs hover:bg-amber-100 transition"
                        >
                          <CreditCard className="h-3.5 w-3.5" />
                          Collect Fee
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleQuickCheckIn(appt._id)}
                        disabled={checkingInId === appt._id}
                        className="inline-flex items-center gap-1 rounded-xl bg-slate-900 text-white px-3 py-1.5 font-bold text-xs hover:bg-slate-800 transition disabled:opacity-50"
                      >
                        {checkingInId === appt._id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Ticket className="h-3.5 w-3.5" />
                        )}
                        Check In
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Active Queues Panel */}
          <div className="lg:col-span-5 rounded-3xl bg-white border border-slate-200/80 p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">Live Consultation Queues</h3>
                <p className="text-xs text-slate-500">Live doctor consulting state</p>
              </div>
              <Link
                to="/receptionist/queue"
                className="text-xs font-bold text-teal-600 hover:text-teal-700 flex items-center gap-1"
              >
                Queue Control <ChevronRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {activeQueues.length === 0 ? (
              <div className="py-10 text-center text-slate-400 rounded-2xl bg-slate-50 border border-dashed border-slate-200">
                <Stethoscope className="mx-auto h-8 w-8 text-slate-300" />
                <p className="mt-2 text-xs font-semibold text-slate-700">No active queues today</p>
                <p className="text-[11px] text-slate-400">Doctor queues open when patients check in.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {activeQueues.map((q) => (
                  <div
                    key={q._id}
                    className="p-4 rounded-2xl bg-slate-50/80 border border-slate-100 space-y-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <h4 className="text-xs font-bold text-slate-900">
                          {getDoctorName(q.doctorId)}
                        </h4>
                        <p className="text-[11px] text-slate-500">
                          {q.doctorId?.specialization || 'Specialist'}
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                        Live
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-center text-xs pt-1">
                      <div className="bg-white rounded-xl p-2 border border-slate-100">
                        <span className="text-[10px] text-slate-400 font-semibold block">Now Serving</span>
                        <span className="text-sm font-black text-purple-600">
                          {q.currentEntryId ? `#${q.currentEntryId.tokenNumber}` : '—'}
                        </span>
                      </div>
                      <div className="bg-white rounded-xl p-2 border border-slate-100">
                        <span className="text-[10px] text-slate-400 font-semibold block">In Line</span>
                        <span className="text-sm font-black text-amber-600">
                          {q.waitingCount ?? 0}
                        </span>
                      </div>
                      <div className="bg-white rounded-xl p-2 border border-slate-100">
                        <span className="text-[10px] text-slate-400 font-semibold block">Completed</span>
                        <span className="text-sm font-black text-emerald-600">
                          {q.completedCount ?? 0}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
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
          fetchStats();
        }}
      />
    </DashboardLayout>
  );
}
