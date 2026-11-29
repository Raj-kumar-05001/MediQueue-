import { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Stethoscope,
  Users,
  CalendarCheck,
  Activity,
  UserPlus,
  Calendar,
  UserCheck,
  BarChart3,
  RefreshCw,
  Clock,
  IndianRupee,
  ArrowUpRight,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { io } from 'socket.io-client';
import {
  DashboardLayout,
  ADMIN_MENU_ITEMS,
  StatsCard,
  DataTable,
  Badge,
  ErrorAlert,
} from '../../components';
import { getAdminDashboard, getRevenueReport } from '../../services/dashboardService';
import { getStoredToken } from '../../services/api';
import {
  formatCurrency,
  formatDate,
  formatShortDate,
  formatTime12h,
  toInputDateString,
  shiftLocalDate,
  extractErrorMessage,
} from '../../utils/formatters';

function getCurrentMonthRange() {
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  return {
    startDate: toInputDateString(monthStart),
    endDate: toInputDateString(now),
  };
}

export default function AdminDashboard() {
  const navigate = useNavigate();
  const [dashboard, setDashboard] = useState(null);
  const [revenueSeries, setRevenueSeries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const fetchDashboardData = useCallback(async (isManualRefresh = false) => {
    if (isManualRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError('');

    try {
      const monthRange = getCurrentMonthRange();
      const fallbackStart = shiftLocalDate(new Date(), -29);
      const startDate =
        monthRange.startDate === monthRange.endDate ? fallbackStart : monthRange.startDate;

      const [adminRes, revenueRes] = await Promise.all([
        getAdminDashboard(),
        getRevenueReport({ startDate, endDate: monthRange.endDate }).catch(() => null),
      ]);

      setDashboard(adminRes?.data || null);
      setRevenueSeries(revenueRes?.data?.byDay || []);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load admin dashboard data.'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboardData(false);
  }, [fetchDashboardData]);

  // Listen for live queue updates in the admin dashboard room
  useEffect(() => {
    const token = getStoredToken();
    if (!token) return undefined;

    const socketUrl =
      import.meta.env.VITE_SOCKET_URL ||
      (typeof window !== 'undefined' ? window.location.origin : '');

    if (!socketUrl) return undefined;

    const socket = io(socketUrl, {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 3,
    });

    socket.on('connect', () => {
      socket.emit('joinDashboard');
    });

    socket.on('queue:updated', () => {
      fetchDashboardData(true);
    });

    return () => {
      socket.disconnect();
    };
  }, [fetchDashboardData]);

  const weeklyChartData = useMemo(() => {
    const rows = dashboard?.weeklyAppointments || [];
    return rows.map((row) => ({
      ...row,
      label: formatShortDate(row.date),
    }));
  }, [dashboard]);

  const monthlyRevenueChartData = useMemo(() => {
    return revenueSeries.map((row) => ({
      ...row,
      label: formatShortDate(row.date),
    }));
  }, [revenueSeries]);

  const totalWaitingAcrossQueues = useMemo(() => {
    return (dashboard?.activeQueues || []).reduce(
      (sum, q) => sum + (q.waitingCount || 0),
      0
    );
  }, [dashboard]);

  const todayStats = dashboard?.todayAppointments || { count: 0, byStatus: {} };
  const completedToday = todayStats.byStatus?.completed || 0;
  const inQueueToday =
    (todayStats.byStatus?.['in-queue'] || 0) + (todayStats.byStatus?.['in-progress'] || 0);

  const recentColumns = [
    {
      key: 'patient',
      label: 'Patient',
      render: (row) => (
        <div>
          <p className="font-semibold text-slate-900">{row.patientId?.name || 'Unknown'}</p>
          <p className="text-xs text-slate-500">{row.patientId?.phone || row.referenceNumber || '—'}</p>
        </div>
      ),
    },
    {
      key: 'doctor',
      label: 'Doctor',
      render: (row) => (
        <div>
          <p className="font-medium text-slate-800">
            Dr. {row.doctorId?.userId?.name || 'Unknown'}
          </p>
          <p className="text-xs text-slate-500">{row.doctorId?.specialization || '—'}</p>
        </div>
      ),
    },
    {
      key: 'dateTime',
      label: 'Schedule',
      render: (row) => (
        <div className="whitespace-nowrap">
          <p className="font-medium text-slate-800">{formatDate(row.appointmentDate)}</p>
          <p className="text-xs text-slate-500">
            {row.startTime ? formatTime12h(row.startTime) : 'Walk-in'}
          </p>
        </div>
      ),
    },
    {
      key: 'type',
      label: 'Type',
      render: (row) => <Badge status={row.appointmentType || 'scheduled'} />,
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => <Badge status={row.status} />,
    },
    {
      key: 'token',
      label: 'Token / Ref',
      align: 'right',
      render: (row) => (
        <span className="font-mono text-xs font-semibold text-slate-700">
          {row.tokenNumber ? `#${row.tokenNumber}` : row.referenceNumber || '—'}
        </span>
      ),
    },
  ];

  return (
    <DashboardLayout
      title="Admin Dashboard"
      subtitle="Clinic overview, live queues, appointment volume, and revenue analytics"
      menuItems={ADMIN_MENU_ITEMS}
      actions={
        <button
          type="button"
          onClick={() => fetchDashboardData(true)}
          disabled={loading || refreshing}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 shadow-xs"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      }
    >
      <div className="space-y-6">
        <ErrorAlert message={error} onRetry={() => fetchDashboardData(false)} />

        {/* Top Stats Cards */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatsCard
            title="Total Doctors"
            value={dashboard?.totalDoctors ?? 0}
            subtitle="Active medical practitioners"
            icon={Stethoscope}
            color="teal"
            loading={loading}
            onClick={() => navigate('/admin/doctors')}
          />
          <StatsCard
            title="Total Patients"
            value={dashboard?.totalPatients ?? 0}
            subtitle="Registered clinic patients"
            icon={Users}
            color="blue"
            loading={loading}
            onClick={() => navigate('/admin/patients')}
          />
          <StatsCard
            title="Today's Appointments"
            value={todayStats.count ?? 0}
            subtitle={`${completedToday} completed · ${inQueueToday} active`}
            icon={CalendarCheck}
            color="violet"
            loading={loading}
            onClick={() => navigate('/admin/appointments')}
          />
          <StatsCard
            title="Active Queues"
            value={dashboard?.activeQueuesCount ?? dashboard?.activeQueues?.length ?? 0}
            subtitle={`${totalWaitingAcrossQueues} patients waiting`}
            icon={Activity}
            color="emerald"
            loading={loading}
          />
        </section>

        {/* Quick Actions Bar */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Quick Actions</h2>
              <p className="text-xs text-slate-500">Jump straight to common clinic operations</p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => navigate('/admin/doctors/add')}
                className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-teal-700 transition-colors"
              >
                <UserPlus className="h-3.5 w-3.5" />
                Add Doctor
              </button>
              <button
                type="button"
                onClick={() => navigate('/admin/appointments')}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
              >
                <Calendar className="h-3.5 w-3.5 text-teal-600" />
                All Appointments
              </button>
              <button
                type="button"
                onClick={() => navigate('/admin/receptionists')}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
              >
                <UserCheck className="h-3.5 w-3.5 text-blue-600" />
                Manage Receptionists
              </button>
              <button
                type="button"
                onClick={() => navigate('/admin/reports')}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
              >
                <BarChart3 className="h-3.5 w-3.5 text-violet-600" />
                Analytics & Reports
              </button>
            </div>
          </div>
        </section>

        {/* Charts Row */}
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Weekly Appointments BarChart */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="mb-4 flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-slate-900">Weekly Appointments</h2>
                <p className="text-xs text-slate-500">Last 7 days appointment status breakdown</p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/admin/reports')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-teal-600 hover:text-teal-700"
              >
                Full Report
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {loading ? (
              <div className="h-72 w-full animate-pulse rounded-xl bg-slate-100" />
            ) : weeklyChartData.length === 0 ? (
              <div className="flex h-72 items-center justify-center rounded-xl border border-dashed border-slate-200 text-sm text-slate-500">
                No appointment data available for this week.
              </div>
            ) : (
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={weeklyChartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 12, fill: '#64748b' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fontSize: 12, fill: '#64748b' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        borderRadius: '12px',
                        border: '1px solid #e2e8f0',
                        boxShadow: '0 4px 12px rgba(15, 23, 42, 0.08)',
                        fontSize: '12px',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar dataKey="count" name="Total" fill="#0d9488" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="completed" name="Completed" fill="#10b981" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="cancelled" name="Cancelled" fill="#f43f5e" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {/* Monthly Revenue LineChart */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="mb-4 flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-slate-900">Monthly Revenue</h2>
                <p className="text-xs text-slate-500">Captured consultation revenue trend</p>
              </div>
              <div className="flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-1.5 text-emerald-700">
                <IndianRupee className="h-4 w-4" />
                <span className="text-sm font-bold tabular-nums">
                  {loading ? '—' : formatCurrency(dashboard?.monthlyRevenue ?? 0)}
                </span>
              </div>
            </div>

            {loading ? (
              <div className="h-72 w-full animate-pulse rounded-xl bg-slate-100" />
            ) : monthlyRevenueChartData.length === 0 ? (
              <div className="flex h-72 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 px-4 text-center">
                <IndianRupee className="h-8 w-8 text-slate-300" />
                <p className="mt-2 text-sm font-medium text-slate-600">
                  No captured payments recorded in this period yet.
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  Revenue points appear automatically as consultations are paid.
                </p>
              </div>
            ) : (
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={monthlyRevenueChartData}
                    margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 12, fill: '#64748b' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 12, fill: '#64748b' }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(val) => `₹${val}`}
                    />
                    <Tooltip
                      formatter={(val) => [formatCurrency(val), 'Revenue']}
                      contentStyle={{
                        borderRadius: '12px',
                        border: '1px solid #e2e8f0',
                        boxShadow: '0 4px 12px rgba(15, 23, 42, 0.08)',
                        fontSize: '12px',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Line
                      type="monotone"
                      dataKey="total"
                      name="Daily Revenue"
                      stroke="#0284c7"
                      strokeWidth={2.5}
                      dot={{ r: 3.5, fill: '#0284c7' }}
                      activeDot={{ r: 6 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </section>

        {/* Active Queues Section */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900">Active Doctor Queues</h2>
              <p className="text-xs text-slate-500">
                Real-time queue status across doctors consulting today
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-700">
              <span className="h-2 w-2 rounded-full bg-teal-500 animate-pulse" />
              {dashboard?.activeQueues?.length || 0} Open Queue(s)
            </span>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {[1, 2, 3].map((item) => (
                <div key={item} className="h-36 animate-pulse rounded-xl bg-slate-100" />
              ))}
            </div>
          ) : !dashboard?.activeQueues?.length ? (
            <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center">
              <Clock className="mx-auto h-8 w-8 text-slate-300" />
              <p className="mt-2 text-sm font-semibold text-slate-700">No active queues right now</p>
              <p className="mt-1 text-xs text-slate-500">
                Queues open automatically when patients check in for today&apos;s appointments.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {dashboard.activeQueues.map((queue) => {
                const docUser = queue.doctorId?.userId;
                const currentEntry = queue.currentEntryId;
                return (
                  <div
                    key={queue._id}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 transition-all hover:border-teal-300 hover:bg-white"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate font-bold text-slate-900">
                          Dr. {docUser?.name || 'Doctor'}
                        </p>
                        <p className="truncate text-xs text-slate-500">
                          {queue.doctorId?.specialization || 'General Practice'}
                        </p>
                      </div>
                      <Badge status={queue.status} />
                    </div>

                    <div className="mt-3 rounded-lg border border-slate-200 bg-white px-3 py-2">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        Now Serving
                      </p>
                      {currentEntry ? (
                        <p className="mt-0.5 text-sm font-bold text-teal-700">
                          Token #{currentEntry.tokenNumber} ·{' '}
                          <span className="font-semibold text-slate-800">
                            {currentEntry.patientId?.name || 'Patient'}
                          </span>
                        </p>
                      ) : (
                        <p className="mt-0.5 text-xs font-medium text-slate-500">
                          No patient currently called
                        </p>
                      )}
                    </div>

                    <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                      <div className="rounded-lg bg-amber-50 px-2 py-1.5">
                        <p className="text-sm font-bold text-amber-700 tabular-nums">
                          {queue.waitingCount ?? 0}
                        </p>
                        <p className="text-[11px] text-amber-600">Waiting</p>
                      </div>
                      <div className="rounded-lg bg-blue-50 px-2 py-1.5">
                        <p className="text-sm font-bold text-blue-700 tabular-nums">
                          {queue.inProgressCount ?? 0}
                        </p>
                        <p className="text-[11px] text-blue-600">In Consult</p>
                      </div>
                      <div className="rounded-lg bg-emerald-50 px-2 py-1.5">
                        <p className="text-sm font-bold text-emerald-700 tabular-nums">
                          {queue.completedCount ?? 0}
                        </p>
                        <p className="text-[11px] text-emerald-600">Completed</p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Recent Appointments Table */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">Recent Appointments</h2>
              <p className="text-xs text-slate-500">Latest 10 appointments across the clinic</p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/admin/appointments')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-teal-600 hover:text-teal-700"
            >
              View All
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <DataTable
            columns={recentColumns}
            data={dashboard?.recentAppointments || []}
            loading={loading}
            emptyMessage="No recent appointments found."
            emptyDescription="Newly booked appointments will appear here."
            onRowClick={() => navigate('/admin/appointments')}
          />
        </section>
      </div>
    </DashboardLayout>
  );
}
