import { useState, useEffect, useCallback } from 'react';
import {
  Calendar,
  Download,
  Eye,
  XCircle,
  UserX,
  Filter,
  RotateCcw,
  Phone,
  Mail,
  FileText,
  Clock,
  CreditCard,
} from 'lucide-react';
import {
  DashboardLayout,
  ADMIN_MENU_ITEMS,
  DataTable,
  Pagination,
  Modal,
  Badge,
  ErrorAlert,
  ConfirmDialog,
  LoadingSpinner,
} from '../../components';
import {
  getAppointments,
  getAppointmentById,
  cancelAppointment,
  markNoShow,
} from '../../services/appointmentService';
import { getDoctors } from '../../services/doctorService';
import { useToast } from '../../context/ToastContext';
import {
  formatDate,
  formatTime12h,
  formatCurrency,
  getTodayDateInput,
  extractErrorMessage,
  exportToCsv,
} from '../../utils/formatters';

const STATUS_OPTIONS = [
  { value: '', label: 'All Statuses' },
  { value: 'pending', label: 'Pending' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'checked-in', label: 'Checked In' },
  { value: 'in-queue', label: 'In Queue' },
  { value: 'in-progress', label: 'In Progress' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'no-show', label: 'No-Show' },
];

const ACTIONABLE_STATUSES = ['pending', 'confirmed', 'checked-in', 'in-queue'];

export default function AppointmentManagement() {
  const toast = useToast();

  const [appointments, setAppointments] = useState([]);
  const [doctors, setDoctors] = useState([]);

  // Filters & pagination
  const [dateFilter, setDateFilter] = useState('');
  const [doctorFilter, setDoctorFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [limit] = useState(10);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 1 });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // View details modal state
  const [selectedAppointment, setSelectedAppointment] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // Cancel confirmation modal state
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancellationReason, setCancellationReason] = useState('');
  const [cancelling, setCancelling] = useState(false);

  // No-show confirmation modal state
  const [noShowTarget, setNoShowTarget] = useState(null);
  const [markingNoShow, setMarkingNoShow] = useState(false);

  useEffect(() => {
    getDoctors({ limit: 100 })
      .then((res) => setDoctors(Array.isArray(res?.data) ? res.data : []))
      .catch(() => {});
  }, []);

  const fetchAppointments = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await getAppointments({
        page,
        limit,
        ...(dateFilter ? { date: dateFilter } : {}),
        ...(doctorFilter ? { doctorId: doctorFilter } : {}),
        ...(statusFilter ? { status: statusFilter } : {}),
      });

      const list = Array.isArray(res?.data) ? res.data : [];
      setAppointments(list);
      setPagination({
        total: res?.pagination?.total ?? list.length,
        totalPages: res?.pagination?.totalPages ?? res?.pagination?.pages ?? 1,
      });
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load appointments list.'));
    } finally {
      setLoading(false);
    }
  }, [page, limit, dateFilter, doctorFilter, statusFilter]);

  useEffect(() => {
    fetchAppointments();
  }, [fetchAppointments]);

  const handleResetFilters = () => {
    setDateFilter('');
    setDoctorFilter('');
    setStatusFilter('');
    setPage(1);
  };

  const handleViewDetails = async (appointment) => {
    setSelectedAppointment(appointment);
    setDetailLoading(true);
    try {
      const res = await getAppointmentById(appointment._id);
      if (res?.data) {
        setSelectedAppointment(res.data);
      }
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Could not refresh appointment details.'));
    } finally {
      setDetailLoading(false);
    }
  };

  const openCancelDialog = (e, appointment) => {
    e.stopPropagation();
    setCancelTarget(appointment);
    setCancellationReason('');
  };

  const openNoShowDialog = (e, appointment) => {
    e.stopPropagation();
    setNoShowTarget(appointment);
  };

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return;
    setCancelling(true);
    try {
      const res = await cancelAppointment(
        cancelTarget._id,
        cancellationReason.trim() || 'Cancelled by clinic administrator'
      );
      const updated = res?.data;
      setAppointments((prev) =>
        prev.map((item) =>
          item._id === cancelTarget._id
            ? updated || {
                ...item,
                status: 'cancelled',
                cancellationReason: cancellationReason.trim() || item.cancellationReason,
              }
            : item
        )
      );
      if (selectedAppointment?._id === cancelTarget._id) {
        setSelectedAppointment((prev) =>
          updated || { ...prev, status: 'cancelled' }
        );
      }
      toast.success('Appointment cancelled successfully.');
      setCancelTarget(null);
      setCancellationReason('');
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to cancel appointment.'));
    } finally {
      setCancelling(false);
    }
  };

  const handleConfirmNoShow = async () => {
    if (!noShowTarget) return;
    setMarkingNoShow(true);
    try {
      const res = await markNoShow(noShowTarget._id);
      const updated = res?.data;
      setAppointments((prev) =>
        prev.map((item) =>
          item._id === noShowTarget._id
            ? updated || { ...item, status: 'no-show' }
            : item
        )
      );
      if (selectedAppointment?._id === noShowTarget._id) {
        setSelectedAppointment((prev) => updated || { ...prev, status: 'no-show' });
      }
      toast.success('Appointment marked as No-Show.');
      setNoShowTarget(null);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to mark appointment as no-show.'));
    } finally {
      setMarkingNoShow(false);
    }
  };

  const handleExport = () => {
    if (!appointments.length) {
      toast.info('No appointments in the current view to export.');
      return;
    }

    const rows = appointments.map((item) => [
      item.referenceNumber || item._id,
      item.patientId?.name || 'Unknown',
      item.patientId?.phone || '',
      `Dr. ${item.doctorId?.userId?.name || 'Unknown'}`,
      item.doctorId?.specialization || '',
      formatDate(item.appointmentDate),
      item.startTime
        ? `${formatTime12h(item.startTime)}${
            item.endTime ? ` - ${formatTime12h(item.endTime)}` : ''
          }`
        : 'Walk-in',
      item.appointmentType || 'scheduled',
      item.status,
      item.tokenNumber ? `#${item.tokenNumber}` : '',
    ]);

    exportToCsv(
      `mediqueue-appointments-page-${page}.csv`,
      [
        'Reference',
        'Patient',
        'Phone',
        'Doctor',
        'Specialization',
        'Date',
        'Time',
        'Type',
        'Status',
        'Token',
      ],
      rows
    );
    toast.success('Current page appointments exported as CSV.');
  };

  const hasActiveFilters = Boolean(dateFilter || doctorFilter || statusFilter);

  const columns = [
    {
      key: 'patient',
      label: 'Patient',
      render: (row) => (
        <div>
          <p className="font-semibold text-slate-900">
            {row.patientId?.name || 'Unknown Patient'}
          </p>
          <p className="text-xs text-slate-500">
            {row.patientId?.phone || row.referenceNumber || '—'}
          </p>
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
      key: 'date',
      label: 'Date',
      render: (row) => (
        <span className="whitespace-nowrap font-medium text-slate-800">
          {formatDate(row.appointmentDate)}
        </span>
      ),
    },
    {
      key: 'time',
      label: 'Time',
      render: (row) => (
        <div className="whitespace-nowrap">
          <p className="text-sm text-slate-800">
            {row.startTime
              ? `${formatTime12h(row.startTime)}${
                  row.endTime ? ` – ${formatTime12h(row.endTime)}` : ''
                }`
              : 'Walk-in Slot'}
          </p>
          {row.tokenNumber && (
            <p className="text-[11px] font-mono text-teal-700">Token #{row.tokenNumber}</p>
          )}
        </div>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => <Badge status={row.status} />,
    },
    {
      key: 'type',
      label: 'Type',
      render: (row) => <Badge status={row.appointmentType || 'scheduled'} />,
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (row) => {
        const canMutate = ACTIONABLE_STATUSES.includes(row.status);
        return (
          <div className="inline-flex items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleViewDetails(row);
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              title="View appointment details"
            >
              <Eye className="h-3.5 w-3.5 text-slate-500" />
              View
            </button>
            <button
              type="button"
              disabled={!canMutate}
              onClick={(e) => openCancelDialog(e, row)}
              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-40"
              title={
                canMutate
                  ? 'Cancel appointment'
                  : `Cannot cancel ${row.status} appointment`
              }
            >
              <XCircle className="h-3.5 w-3.5" />
              Cancel
            </button>
            <button
              type="button"
              disabled={!canMutate}
              onClick={(e) => openNoShowDialog(e, row)}
              className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-40"
              title={
                canMutate
                  ? 'Mark patient as no-show'
                  : `Cannot mark ${row.status} as no-show`
              }
            >
              <UserX className="h-3.5 w-3.5" />
              No-Show
            </button>
          </div>
        );
      },
    },
  ];

  return (
    <DashboardLayout
      title="Appointment Management"
      subtitle="Inspect clinic-wide appointments, manage cancellations, and track no-shows"
      menuItems={ADMIN_MENU_ITEMS}
      actions={
        <button
          type="button"
          onClick={handleExport}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 shadow-xs"
        >
          <Download className="h-3.5 w-3.5 text-teal-600" />
          Export CSV
        </button>
      }
    >
      <div className="space-y-5">
        {/* Filters Row */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-4 items-end">
            <div>
              <label className="mb-1 flex items-center justify-between text-xs font-semibold text-slate-700">
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5 text-slate-400" />
                  Date
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setDateFilter(getTodayDateInput());
                    setPage(1);
                  }}
                  className="text-[11px] font-semibold text-teal-600 hover:text-teal-700"
                >
                  Today
                </button>
              </label>
              <input
                type="date"
                value={dateFilter}
                onChange={(e) => {
                  setDateFilter(e.target.value);
                  setPage(1);
                }}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
              />
            </div>

            <div>
              <label className="mb-1 flex items-center gap-1 text-xs font-semibold text-slate-700">
                <Filter className="h-3.5 w-3.5 text-slate-400" />
                Doctor
              </label>
              <select
                value={doctorFilter}
                onChange={(e) => {
                  setDoctorFilter(e.target.value);
                  setPage(1);
                }}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
              >
                <option value="">All Doctors</option>
                {doctors.map((doc) => (
                  <option key={doc._id} value={doc._id}>
                    Dr. {doc.userId?.name || 'Doctor'} — {doc.specialization}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Status</label>
              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
              >
                {STATUS_OPTIONS.map((opt) => (
                  <option key={opt.value || 'all'} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center justify-between gap-2 md:justify-end">
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Clear Filters
                </button>
              )}
              <span className="text-xs font-medium text-slate-500">
                {pagination.total} appointment{pagination.total === 1 ? '' : 's'}
              </span>
            </div>
          </div>
        </section>

        <ErrorAlert message={error} onRetry={fetchAppointments} />

        {/* Appointments Table */}
        <DataTable
          columns={columns}
          data={appointments}
          loading={loading}
          onRowClick={handleViewDetails}
          emptyMessage="No appointments found for the selected filters."
          emptyDescription="Try clearing filters or selecting another date range."
        />

        {/* Pagination */}
        <Pagination
          page={page}
          totalPages={pagination.totalPages}
          total={pagination.total}
          limit={limit}
          onPageChange={setPage}
        />
      </div>

      {/* Appointment Details Modal */}
      <Modal
        isOpen={Boolean(selectedAppointment)}
        onClose={() => setSelectedAppointment(null)}
        title="Appointment Details"
        subtitle={
          selectedAppointment?.referenceNumber
            ? `Reference ${selectedAppointment.referenceNumber}`
            : undefined
        }
        size="lg"
        footer={
          <>
            {selectedAppointment &&
              ACTIONABLE_STATUSES.includes(selectedAppointment.status) && (
                <>
                  <button
                    type="button"
                    onClick={(e) => {
                      openNoShowDialog(e, selectedAppointment);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                  >
                    <UserX className="h-3.5 w-3.5" />
                    Mark No-Show
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      openCancelDialog(e, selectedAppointment);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    Cancel Appointment
                  </button>
                </>
              )}
            <button
              type="button"
              onClick={() => setSelectedAppointment(null)}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Close
            </button>
          </>
        }
      >
        {selectedAppointment && (
          <div className="space-y-5">
            {detailLoading && <LoadingSpinner size="sm" label="Refreshing record..." />}

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <Badge status={selectedAppointment.status} />
                <Badge status={selectedAppointment.appointmentType || 'scheduled'} />
                {selectedAppointment.tokenNumber && (
                  <span className="rounded-full bg-teal-100 px-2.5 py-0.5 text-xs font-bold text-teal-800">
                    Token #{selectedAppointment.tokenNumber}
                  </span>
                )}
              </div>
              <div className="text-xs font-medium text-slate-600 flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-slate-400" />
                {formatDate(selectedAppointment.appointmentDate)} ·{' '}
                {selectedAppointment.startTime
                  ? `${formatTime12h(selectedAppointment.startTime)}${
                      selectedAppointment.endTime
                        ? ` – ${formatTime12h(selectedAppointment.endTime)}`
                        : ''
                    }`
                  : 'Walk-in'}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Patient
                </p>
                <p className="mt-1 text-sm font-bold text-slate-900">
                  {selectedAppointment.patientId?.name || 'Unknown'}
                </p>
                <div className="mt-2 space-y-1 text-xs text-slate-600">
                  <p className="flex items-center gap-1.5">
                    <Phone className="h-3.5 w-3.5 text-slate-400" />
                    {selectedAppointment.patientId?.phone || 'Not provided'}
                  </p>
                  <p className="flex items-center gap-1.5">
                    <Mail className="h-3.5 w-3.5 text-slate-400" />
                    {selectedAppointment.patientId?.email || 'Not provided'}
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Assigned Doctor
                </p>
                <p className="mt-1 text-sm font-bold text-slate-900">
                  Dr. {selectedAppointment.doctorId?.userId?.name || 'Unknown'}
                </p>
                <p className="text-xs text-teal-700 font-medium">
                  {selectedAppointment.doctorId?.specialization || '—'}
                </p>
                <p className="mt-2 flex items-center gap-1.5 text-xs text-slate-600">
                  <CreditCard className="h-3.5 w-3.5 text-slate-400" />
                  Fee:{' '}
                  {selectedAppointment.doctorId?.consultationFee !== undefined
                    ? formatCurrency(selectedAppointment.doctorId.consultationFee)
                    : '—'}{' '}
                  ({selectedAppointment.paymentStatus || 'not-required'})
                </p>
              </div>
            </div>

            {(selectedAppointment.reason ||
              selectedAppointment.notes ||
              selectedAppointment.cancellationReason) && (
              <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                {selectedAppointment.reason && (
                  <div>
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                      <FileText className="h-3.5 w-3.5 text-slate-400" />
                      Visit Reason
                    </p>
                    <p className="mt-0.5 text-sm text-slate-700">
                      {selectedAppointment.reason}
                    </p>
                  </div>
                )}
                {selectedAppointment.notes && (
                  <div>
                    <p className="text-xs font-semibold text-slate-700">Clinical Notes</p>
                    <p className="mt-0.5 text-sm text-slate-700">{selectedAppointment.notes}</p>
                  </div>
                )}
                {selectedAppointment.cancellationReason && (
                  <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2">
                    <p className="text-xs font-semibold text-rose-800">Cancellation Reason</p>
                    <p className="mt-0.5 text-xs text-rose-700">
                      {selectedAppointment.cancellationReason}
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Cancel Appointment Confirmation */}
      <ConfirmDialog
        isOpen={Boolean(cancelTarget)}
        onClose={() => {
          setCancelTarget(null);
          setCancellationReason('');
        }}
        onConfirm={handleConfirmCancel}
        loading={cancelling}
        title="Cancel Appointment"
        message={`Cancel the appointment for ${
          cancelTarget?.patientId?.name || 'this patient'
        } with Dr. ${cancelTarget?.doctorId?.userId?.name || 'Doctor'}?`}
        confirmText="Cancel Appointment"
        confirmVariant="danger"
      >
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Cancellation Reason (optional)
          </label>
          <textarea
            rows={2}
            maxLength={500}
            value={cancellationReason}
            onChange={(e) => setCancellationReason(e.target.value)}
            placeholder="Reason for cancelling this appointment..."
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
          />
        </div>
      </ConfirmDialog>

      {/* Mark No-Show Confirmation */}
      <ConfirmDialog
        isOpen={Boolean(noShowTarget)}
        onClose={() => setNoShowTarget(null)}
        onConfirm={handleConfirmNoShow}
        loading={markingNoShow}
        title="Mark as No-Show"
        message={`Mark ${
          noShowTarget?.patientId?.name || 'this patient'
        } as No-Show? This will update the appointment status and remove any active waiting token.`}
        confirmText="Mark No-Show"
        confirmVariant="danger"
      />
    </DashboardLayout>
  );
}
