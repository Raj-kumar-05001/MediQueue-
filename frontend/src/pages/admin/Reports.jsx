import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Download,
  Calendar,
  TrendingUp,
  IndianRupee,
  CheckCircle2,
  XCircle,
  UserX,
  RefreshCw,
} from 'lucide-react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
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
import {
  DashboardLayout,
  ADMIN_MENU_ITEMS,
  StatsCard,
  DataTable,
  ErrorAlert,
} from '../../components';
import { getAppointmentReport, getRevenueReport } from '../../services/dashboardService';
import { getDoctors } from '../../services/doctorService';
import { useToast } from '../../context/ToastContext';
import {
  formatCurrency,
  formatDate,
  formatShortDate,
  toInputDateString,
  shiftLocalDate,
  extractErrorMessage,
  exportToCsv,
} from '../../utils/formatters';

const STATUS_COLORS = {
  completed: '#10b981',
  confirmed: '#3b82f6',
  pending: '#f59e0b',
  'checked-in': '#6366f1',
  'in-queue': '#8b5cf6',
  'in-progress': '#0d9488',
  cancelled: '#f43f5e',
  'no-show': '#f97316',
};

const FALLBACK_COLORS = ['#0d9488', '#3b82f6', '#8b5cf6', '#f59e0b', '#f43f5e', '#10b981'];

export default function Reports() {
  const toast = useToast();
  const [startDate, setStartDate] = useState(() => shiftLocalDate(new Date(), -29));
  const [endDate, setEndDate] = useState(() => toInputDateString(new Date()));
  const [selectedDoctorId, setSelectedDoctorId] = useState('');
  const [doctors, setDoctors] = useState([]);

  const [appointmentReport, setAppointmentReport] = useState(null);
  const [revenueReport, setRevenueReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    getDoctors({ limit: 100 })
      .then((res) => setDoctors(res?.data || []))
      .catch(() => {});
  }, []);

  const fetchReports = useCallback(async () => {
    if (startDate && endDate && startDate > endDate) {
      setError('Start date cannot be after end date.');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const params = {
        startDate,
        endDate,
        ...(selectedDoctorId ? { doctorId: selectedDoctorId } : {}),
      };

      const [apptRes, revRes] = await Promise.all([
        getAppointmentReport(params),
        getRevenueReport(params),
      ]);

      setAppointmentReport(apptRes?.data || null);
      setRevenueReport(revRes?.data || null);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load analytics reports.'));
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate, selectedDoctorId]);

  useEffect(() => {
    fetchReports();
  }, [fetchReports]);

  const applyPreset = (days) => {
    const today = new Date();
    setEndDate(toInputDateString(today));
    if (days === 'month') {
      const firstDay = new Date(today.getFullYear(), today.getMonth(), 1);
      setStartDate(toInputDateString(firstDay));
    } else {
      setStartDate(shiftLocalDate(today, -(days - 1)));
    }
  };

  const statusCountsMap = useMemo(() => {
    const map = {};
    for (const item of appointmentReport?.byStatus || []) {
      map[item.status] = item.count;
    }
    return map;
  }, [appointmentReport]);

  const dailyAppointmentSeries = useMemo(() => {
    return (appointmentReport?.byDay || []).map((item) => ({
      ...item,
      label: formatShortDate(item.date),
    }));
  }, [appointmentReport]);

  const dailyRevenueSeries = useMemo(() => {
    return (revenueReport?.byDay || []).map((item) => ({
      ...item,
      label: formatShortDate(item.date),
    }));
  }, [revenueReport]);

  const handleExportAppointments = () => {
    const rows = (appointmentReport?.byDay || []).map((item) => [
      item.date,
      item.count,
      item.completed,
      item.cancelled,
    ]);
    if (!rows.length) {
      toast.info('No appointment report data available to export.');
      return;
    }
    exportToCsv(
      `mediqueue-appointments-report-${startDate}-to-${endDate}.csv`,
      ['Date', 'Total Appointments', 'Completed', 'Cancelled'],
      rows
    );
    toast.success('Appointments report exported as CSV.');
  };

  const handleExportRevenue = () => {
    const rows = (revenueReport?.byDoctor || []).map((item) => [
      item.doctorName,
      item.specialization || '',
      item.count,
      item.total,
    ]);
    if (!rows.length) {
      toast.info('No revenue report data available to export.');
      return;
    }
    exportToCsv(
      `mediqueue-revenue-report-${startDate}-to-${endDate}.csv`,
      ['Doctor', 'Specialization', 'Transactions', 'Total Revenue (INR)'],
      rows
    );
    toast.success('Revenue report exported as CSV.');
  };

  const doctorRevenueColumns = [
    {
      key: 'doctorName',
      label: 'Doctor',
      render: (row) => (
        <div>
          <p className="font-semibold text-slate-900">Dr. {row.doctorName}</p>
          <p className="text-xs text-slate-500">{row.specialization || '—'}</p>
        </div>
      ),
    },
    {
      key: 'count',
      label: 'Transactions',
      align: 'right',
      render: (row) => <span className="font-medium tabular-nums">{row.count ?? 0}</span>,
    },
    {
      key: 'total',
      label: 'Total Revenue',
      align: 'right',
      render: (row) => (
        <span className="font-bold text-emerald-700 tabular-nums">
          {formatCurrency(row.total ?? 0)}
        </span>
      ),
    },
  ];

  const dailyBreakdownColumns = [
    {
      key: 'date',
      label: 'Date',
      render: (row) => <span className="font-medium text-slate-800">{formatDate(row.date)}</span>,
    },
    {
      key: 'count',
      label: 'Total',
      align: 'right',
      render: (row) => <span className="font-semibold tabular-nums">{row.count}</span>,
    },
    {
      key: 'completed',
      label: 'Completed',
      align: 'right',
      render: (row) => <span className="text-emerald-700 font-medium tabular-nums">{row.completed}</span>,
    },
    {
      key: 'cancelled',
      label: 'Cancelled',
      align: 'right',
      render: (row) => <span className="text-rose-600 font-medium tabular-nums">{row.cancelled}</span>,
    },
  ];

  return (
    <DashboardLayout
      title="Reports & Analytics"
      subtitle="Analyze appointment trends, doctor performance, and clinic revenue"
      menuItems={ADMIN_MENU_ITEMS}
      actions={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportAppointments}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 shadow-xs"
          >
            <Download className="h-3.5 w-3.5" />
            Export Appointments
          </button>
          <button
            type="button"
            onClick={handleExportRevenue}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3 py-2 text-xs font-semibold text-white hover:bg-teal-700 shadow-xs"
          >
            <Download className="h-3.5 w-3.5" />
            Export Revenue
          </button>
        </div>
      }
    >
      <div className="space-y-6">
        {/* Date Range & Doctor Filter Bar */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 flex-1">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Start Date
                </label>
                <input
                  type="date"
                  value={startDate}
                  max={endDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  End Date
                </label>
                <input
                  type="date"
                  value={endDate}
                  min={startDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Doctor Filter
                </label>
                <select
                  value={selectedDoctorId}
                  onChange={(e) => setSelectedDoctorId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                >
                  <option value="">All Doctors</option>
                  {doctors.map((doc) => (
                    <option key={doc._id} value={doc._id}>
                      Dr. {doc.userId?.name || 'Doctor'} ({doc.specialization})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => applyPreset(7)}
                className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                Last 7 Days
              </button>
              <button
                type="button"
                onClick={() => applyPreset(30)}
                className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                Last 30 Days
              </button>
              <button
                type="button"
                onClick={() => applyPreset('month')}
                className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                This Month
              </button>
              <button
                type="button"
                onClick={() => applyPreset(90)}
                className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                Last 90 Days
              </button>
              <button
                type="button"
                onClick={fetchReports}
                disabled={loading}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                Apply
              </button>
            </div>
          </div>
        </section>

        <ErrorAlert message={error} onRetry={fetchReports} />

        {/* Appointment Summary Stats */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">Appointment Report</h2>
            <span className="text-xs text-slate-500">
              {formatDate(startDate)} – {formatDate(endDate)}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatsCard
              title="Total Appointments"
              value={appointmentReport?.totalAppointments ?? 0}
              icon={Calendar}
              color="teal"
              loading={loading}
            />
            <StatsCard
              title="Completed"
              value={statusCountsMap.completed ?? 0}
              icon={CheckCircle2}
              color="emerald"
              loading={loading}
            />
            <StatsCard
              title="Cancelled"
              value={statusCountsMap.cancelled ?? 0}
              icon={XCircle}
              color="rose"
              loading={loading}
            />
            <StatsCard
              title="No-Show"
              value={statusCountsMap['no-show'] ?? 0}
              icon={UserX}
              color="amber"
              loading={loading}
            />
          </div>

          {/* Appointment Charts: By Status (PieChart) & By Doctor (BarChart) */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h3 className="text-sm font-bold text-slate-900">Appointments by Status</h3>
              <p className="text-xs text-slate-500 mb-4">Distribution across appointment outcomes</p>

              {loading ? (
                <div className="h-72 animate-pulse rounded-xl bg-slate-100" />
              ) : !(appointmentReport?.byStatus || []).length ? (
                <div className="flex h-72 items-center justify-center rounded-xl border border-dashed border-slate-200 text-sm text-slate-500">
                  No appointments recorded in this date range.
                </div>
              ) : (
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={appointmentReport.byStatus}
                        dataKey="count"
                        nameKey="status"
                        cx="50%"
                        cy="50%"
                        innerRadius={55}
                        outerRadius={95}
                        paddingAngle={3}
                      >
                        {appointmentReport.byStatus.map((entry, idx) => (
                          <Cell
                            key={entry.status}
                            fill={
                              STATUS_COLORS[entry.status] ||
                              FALLBACK_COLORS[idx % FALLBACK_COLORS.length]
                            }
                          />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(value, name) => [value, String(name).toUpperCase()]}
                        contentStyle={{
                          borderRadius: '12px',
                          border: '1px solid #e2e8f0',
                          fontSize: '12px',
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: '12px' }} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h3 className="text-sm font-bold text-slate-900">Appointments by Doctor</h3>
              <p className="text-xs text-slate-500 mb-4">Volume and completion per practitioner</p>

              {loading ? (
                <div className="h-72 animate-pulse rounded-xl bg-slate-100" />
              ) : !(appointmentReport?.byDoctor || []).length ? (
                <div className="flex h-72 items-center justify-center rounded-xl border border-dashed border-slate-200 text-sm text-slate-500">
                  No doctor appointment breakdown available.
                </div>
              ) : (
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={appointmentReport.byDoctor}
                      margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis
                        dataKey="doctorName"
                        tick={{ fontSize: 11, fill: '#64748b' }}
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
                          fontSize: '12px',
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: '12px' }} />
                      <Bar dataKey="total" name="Total" fill="#0d9488" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="completed" name="Completed" fill="#10b981" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="cancelled" name="Cancelled" fill="#f43f5e" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>

          {/* Appointments By Day Table & BarChart */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h3 className="text-sm font-bold text-slate-900">Daily Appointment Volume</h3>
              <p className="text-xs text-slate-500 mb-4">Day-by-day appointment counts</p>
              {loading ? (
                <div className="h-64 animate-pulse rounded-xl bg-slate-100" />
              ) : dailyAppointmentSeries.length === 0 ? (
                <div className="flex h-64 items-center justify-center rounded-xl border border-dashed border-slate-200 text-sm text-slate-500">
                  No daily entries in selected date range.
                </div>
              ) : (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={dailyAppointmentSeries}
                      margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                      <Tooltip
                        contentStyle={{
                          borderRadius: '12px',
                          border: '1px solid #e2e8f0',
                          fontSize: '12px',
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: '12px' }} />
                      <Bar dataKey="count" name="Appointments" fill="#0284c7" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="completed" name="Completed" fill="#10b981" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="lg:col-span-1">
              <DataTable
                columns={dailyBreakdownColumns}
                data={(appointmentReport?.byDay || []).slice(-8)}
                loading={loading}
                emptyMessage="No daily appointment data"
                skeletonRows={4}
              />
            </div>
          </div>
        </section>

        {/* Revenue Report Section */}
        <section className="space-y-4 pt-2">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">Revenue Report</h2>
            <span className="text-xs text-slate-500">Captured transactions only</span>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <StatsCard
              title="Total Revenue"
              value={formatCurrency(revenueReport?.totalRevenue ?? 0)}
              icon={IndianRupee}
              color="emerald"
              loading={loading}
            />
            <StatsCard
              title="Total Transactions"
              value={revenueReport?.totalTransactions ?? 0}
              icon={TrendingUp}
              color="blue"
              loading={loading}
            />
            <StatsCard
              title="Average Transaction"
              value={formatCurrency(revenueReport?.averageTransaction ?? 0)}
              icon={IndianRupee}
              color="indigo"
              loading={loading}
            />
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Daily Revenue LineChart */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h3 className="text-sm font-bold text-slate-900">Daily Revenue Trend</h3>
              <p className="text-xs text-slate-500 mb-4">Captured payments over selected dates</p>

              {loading ? (
                <div className="h-72 animate-pulse rounded-xl bg-slate-100" />
              ) : dailyRevenueSeries.length === 0 ? (
                <div className="flex h-72 items-center justify-center rounded-xl border border-dashed border-slate-200 text-sm text-slate-500">
                  No captured payments recorded in this period.
                </div>
              ) : (
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart
                      data={dailyRevenueSeries}
                      margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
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
                          fontSize: '12px',
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: '12px' }} />
                      <Line
                        type="monotone"
                        dataKey="total"
                        name="Revenue (INR)"
                        stroke="#10b981"
                        strokeWidth={2.5}
                        dot={{ r: 3.5, fill: '#10b981' }}
                        activeDot={{ r: 6 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            {/* Revenue By Doctor Table */}
            <div className="space-y-3">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <h3 className="text-sm font-bold text-slate-900">Revenue by Doctor</h3>
                <p className="text-xs text-slate-500 mb-4">Top earning practitioners in date range</p>
                <DataTable
                  columns={doctorRevenueColumns}
                  data={revenueReport?.byDoctor || []}
                  loading={loading}
                  emptyMessage="No doctor revenue records found."
                  skeletonRows={4}
                />
              </div>
            </div>
          </div>
        </section>
      </div>
    </DashboardLayout>
  );
}
