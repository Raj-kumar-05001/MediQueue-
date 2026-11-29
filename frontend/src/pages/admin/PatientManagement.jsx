import { useState, useEffect, useCallback, useRef } from 'react';
import {
  Users,
  Phone,
  Mail,
  Calendar,
  MapPin,
  Droplets,
  User as UserIcon,
  CalendarCheck,
  Clock,
  FileText,
  RefreshCw,
} from 'lucide-react';
import {
  DashboardLayout,
  ADMIN_MENU_ITEMS,
  DataTable,
  SearchBar,
  Pagination,
  Modal,
  Badge,
  ErrorAlert,
  LoadingSpinner,
} from '../../components';
import {
  getPatients,
  getPatientById,
  getPatientHistory,
} from '../../services/patientService';
import {
  formatDate,
  formatTime12h,
  getInitials,
  extractErrorMessage,
} from '../../utils/formatters';

function formatPatientEmail(email) {
  if (!email) return '—';
  if (email.endsWith('@mediqueue.local')) return 'Walk-in (no email)';
  return email;
}

export default function PatientManagement() {
  const [patients, setPatients] = useState([]);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [limit] = useState(10);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Cache total appointments per patient ID without overflowing backend rate limit
  const [appointmentCounts, setAppointmentCounts] = useState({});
  const fetchedCountIdsRef = useRef(new Set());

  // Patient detail & history modal state
  const [selectedPatient, setSelectedPatient] = useState(null);
  const [patientHistory, setPatientHistory] = useState([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const fetchPatientCounts = useCallback(async (rows) => {
    const missingIds = rows
      .map((p) => p._id)
      .filter(
        (id) =>
          id &&
          !fetchedCountIdsRef.current.has(id)
      );

    if (!missingIds.length) return;
    missingIds.forEach((id) => fetchedCountIdsRef.current.add(id));

    const results = await Promise.allSettled(
      missingIds.map(async (id) => {
        const res = await getPatientHistory(id, { limit: 1 });
        return {
          id,
          total: res?.pagination?.total ?? (Array.isArray(res?.data?.appointments) ? res.data.appointments.length : 0),
        };
      })
    );

    const updates = {};
    results.forEach((result) => {
      if (result.status === 'fulfilled') {
        updates[result.value.id] = result.value.total;
      }
    });

    if (Object.keys(updates).length > 0) {
      setAppointmentCounts((prev) => ({ ...prev, ...updates }));
    }
  }, []);

  const fetchPatients = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await getPatients({
        page,
        limit,
        ...(debouncedSearch ? { search: debouncedSearch } : {}),
      });
      const list = Array.isArray(res?.data) ? res.data : [];
      setPatients(list);
      setPagination({
        total: res?.pagination?.total ?? list.length,
        totalPages: res?.pagination?.pages ?? res?.pagination?.totalPages ?? 1,
      });

      // Seed any pre-populated totalAppointments field first
      const preseeded = {};
      const needFetch = [];
      list.forEach((item) => {
        if (typeof item.totalAppointments === 'number') {
          preseeded[item._id] = item.totalAppointments;
          fetchedCountIdsRef.current.add(item._id);
        } else {
          needFetch.push(item);
        }
      });
      if (Object.keys(preseeded).length > 0) {
        setAppointmentCounts((prev) => ({ ...prev, ...preseeded }));
      }
      if (needFetch.length > 0) {
        fetchPatientCounts(needFetch);
      }
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load patients directory.'));
    } finally {
      setLoading(false);
    }
  }, [page, limit, debouncedSearch, fetchPatientCounts]);

  useEffect(() => {
    fetchPatients();
  }, [fetchPatients]);

  const handleViewPatient = async (patient) => {
    setSelectedPatient(patient);
    setPatientHistory([]);
    setDetailError('');
    setDetailLoading(true);

    try {
      const res = await getPatientById(patient._id);
      const detailPatient = res?.data?.patient || patient;
      const historyList = Array.isArray(res?.data?.appointments)
        ? res.data.appointments
        : [];
      setSelectedPatient(detailPatient);
      setPatientHistory(historyList);
      setAppointmentCounts((prev) => ({
        ...prev,
        [patient._id]: historyList.length,
      }));
    } catch (err) {
      setDetailError(extractErrorMessage(err, 'Could not load complete patient visit history.'));
    } finally {
      setDetailLoading(false);
    }
  };

  const columns = [
    {
      key: 'name',
      label: 'Name',
      render: (row) => (
        <div className="flex items-center gap-3">
          {row.profileImage ? (
            <img
              src={row.profileImage}
              alt={row.name}
              className="h-10 w-10 rounded-full object-cover border border-slate-200"
            />
          ) : (
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-sky-100 text-xs font-bold text-sky-700">
              {getInitials(row.name)}
            </div>
          )}
          <div className="min-w-0">
            <p className="font-semibold text-slate-900 truncate">{row.name || 'Unnamed Patient'}</p>
            <p className="text-xs text-slate-500 capitalize">
              {[row.gender, row.bloodGroup].filter(Boolean).join(' · ') || 'Patient'}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: 'phone',
      label: 'Phone',
      render: (row) => (
        <span className="font-medium text-slate-700 whitespace-nowrap">
          {row.phone || '—'}
        </span>
      ),
    },
    {
      key: 'email',
      label: 'Email',
      render: (row) => (
        <span
          className={`text-sm ${
            row.email?.endsWith('@mediqueue.local')
              ? 'text-slate-400 italic'
              : 'text-slate-700'
          }`}
        >
          {formatPatientEmail(row.email)}
        </span>
      ),
    },
    {
      key: 'registeredDate',
      label: 'Registered Date',
      render: (row) => (
        <span className="whitespace-nowrap text-slate-700">{formatDate(row.createdAt)}</span>
      ),
    },
    {
      key: 'totalAppointments',
      label: 'Total Appointments',
      align: 'center',
      render: (row) => {
        const count =
          typeof row.totalAppointments === 'number'
            ? row.totalAppointments
            : appointmentCounts[row._id];

        if (count === undefined) {
          return <span className="text-xs text-slate-400">...</span>;
        }
        return (
          <span className="inline-flex items-center justify-center rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-bold text-teal-700 ring-1 ring-inset ring-teal-200 tabular-nums">
            {count}
          </span>
        );
      },
    },
  ];

  const completedVisits = patientHistory.filter((a) => a.status === 'completed').length;
  const cancelledOrNoShow = patientHistory.filter((a) =>
    ['cancelled', 'no-show'].includes(a.status)
  ).length;
  const activeVisits = patientHistory.length - completedVisits - cancelledOrNoShow;

  return (
    <DashboardLayout
      title="Patient Directory"
      subtitle="Search registered clinic patients and inspect appointment histories"
      menuItems={ADMIN_MENU_ITEMS}
      actions={
        <button
          type="button"
          onClick={fetchPatients}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 shadow-xs"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      }
    >
      <div className="space-y-5">
        {/* Search Bar + Total Pill */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <SearchBar
            value={search}
            onChange={setSearch}
            placeholder="Search by patient name, phone number, or email..."
            className="w-full sm:max-w-md"
          />

          <div className="flex items-center gap-2 self-start sm:self-auto rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-600 shadow-xs">
            <Users className="h-4 w-4 text-teal-600" />
            <span>
              {pagination.total} registered patient{pagination.total === 1 ? '' : 's'}
            </span>
          </div>
        </div>

        <ErrorAlert message={error} onRetry={fetchPatients} />

        {/* Patients Table */}
        <DataTable
          columns={columns}
          data={patients}
          loading={loading}
          onRowClick={handleViewPatient}
          emptyMessage="No patients match your search."
          emptyDescription="Try clearing the search query or wait for new patient registrations."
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

      {/* Patient History Modal */}
      <Modal
        isOpen={Boolean(selectedPatient)}
        onClose={() => setSelectedPatient(null)}
        title="Patient Profile & Visit History"
        subtitle={selectedPatient?.name}
        size="lg"
        footer={
          <button
            type="button"
            onClick={() => setSelectedPatient(null)}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Close
          </button>
        }
      >
        {selectedPatient && (
          <div className="space-y-5">
            {/* Demographics Header */}
            <div className="flex flex-col sm:flex-row sm:items-center gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-4">
              {selectedPatient.profileImage ? (
                <img
                  src={selectedPatient.profileImage}
                  alt={selectedPatient.name}
                  className="h-14 w-14 rounded-2xl object-cover border border-slate-200 shrink-0"
                />
              ) : (
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-sky-600 text-base font-bold text-white">
                  {getInitials(selectedPatient.name)}
                </div>
              )}

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-bold text-slate-900">
                    {selectedPatient.name}
                  </h3>
                  <Badge status={selectedPatient.isActive !== false} />
                </div>

                <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2 text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1.5">
                    <Phone className="h-3.5 w-3.5 text-slate-400" />
                    {selectedPatient.phone || 'Not provided'}
                  </span>
                  <span className="inline-flex items-center gap-1.5 truncate">
                    <Mail className="h-3.5 w-3.5 text-slate-400" />
                    {formatPatientEmail(selectedPatient.email)}
                  </span>
                  <span className="inline-flex items-center gap-1.5 capitalize">
                    <UserIcon className="h-3.5 w-3.5 text-slate-400" />
                    Gender: {selectedPatient.gender || 'Not specified'}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Droplets className="h-3.5 w-3.5 text-rose-400" />
                    Blood Group: {selectedPatient.bloodGroup || 'Unknown'}
                  </span>
                  {selectedPatient.dateOfBirth && (
                    <span className="inline-flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 text-slate-400" />
                      DOB: {formatDate(selectedPatient.dateOfBirth)}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-slate-400" />
                    Registered: {formatDate(selectedPatient.createdAt)}
                  </span>
                </div>

                {selectedPatient.address && (
                  <p className="mt-2 inline-flex items-start gap-1.5 text-xs text-slate-600">
                    <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0 mt-0.5" />
                    <span>{selectedPatient.address}</span>
                  </p>
                )}
              </div>
            </div>

            <ErrorAlert message={detailError} />

            {/* Visit Summary Stats */}
            {!detailLoading && !detailError && (
              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-center">
                  <p className="text-lg font-bold text-slate-900 tabular-nums">
                    {patientHistory.length}
                  </p>
                  <p className="text-[11px] font-medium text-slate-500">Total Visits</p>
                </div>
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-center">
                  <p className="text-lg font-bold text-emerald-700 tabular-nums">
                    {completedVisits}
                  </p>
                  <p className="text-[11px] font-medium text-emerald-600">Completed</p>
                </div>
                <div className="rounded-xl border border-blue-200 bg-blue-50/70 px-3.5 py-2.5 text-center">
                  <p className="text-lg font-bold text-blue-700 tabular-nums">
                    {activeVisits}
                  </p>
                  <p className="text-[11px] font-medium text-blue-600">Upcoming / Active</p>
                </div>
              </div>
            )}

            {/* Appointment History List */}
            <div>
              <h4 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900">
                <CalendarCheck className="h-4 w-4 text-teal-600" />
                Appointment History
              </h4>

              {detailLoading ? (
                <LoadingSpinner label="Loading visit history..." />
              ) : patientHistory.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 py-8 text-center">
                  <FileText className="mx-auto h-7 w-7 text-slate-300" />
                  <p className="mt-2 text-sm font-medium text-slate-700">
                    No appointments recorded yet
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Visits booked or checked in for this patient will appear here.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                  {patientHistory.map((appt) => {
                    const doctorName = appt.doctorId?.userId?.name || 'Doctor';
                    const specialization = appt.doctorId?.specialization || '';
                    return (
                      <div
                        key={appt._id}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3.5"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-semibold text-slate-900">
                              Dr. {doctorName}
                            </p>
                            {specialization && (
                              <span className="text-xs text-slate-500">
                                ({specialization})
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-xs text-slate-600">
                            {formatDate(appt.appointmentDate)} ·{' '}
                            {appt.startTime
                              ? `${formatTime12h(appt.startTime)}${
                                  appt.endTime ? ` – ${formatTime12h(appt.endTime)}` : ''
                                }`
                              : 'Walk-in'}
                            {appt.tokenNumber ? ` · Token #${appt.tokenNumber}` : ''}
                            {appt.referenceNumber ? ` · Ref ${appt.referenceNumber}` : ''}
                          </p>
                          {(appt.reason || appt.cancellationReason) && (
                            <p className="mt-1 text-xs text-slate-500">
                              {appt.cancellationReason
                                ? `Cancellation note: ${appt.cancellationReason}`
                                : `Reason: ${appt.reason}`}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <Badge status={appt.appointmentType || 'scheduled'} />
                          <Badge status={appt.status} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </DashboardLayout>
  );
}
