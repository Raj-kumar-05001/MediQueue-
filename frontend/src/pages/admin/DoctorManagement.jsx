import { useState, useEffect, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  UserPlus,
  Edit3,
  Power,
  Loader2,
  Mail,
  Phone,
  Clock,
  Award,
  Stethoscope,
  Calendar,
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
  ConfirmDialog,
} from '../../components';
import {
  getDoctors,
  getDoctorById,
  updateDoctor,
  toggleDoctorStatus,
} from '../../services/doctorService';
import {
  DOCTOR_SPECIALIZATIONS,
  APPOINTMENT_DURATIONS,
  DAYS_OF_WEEK,
} from '../../constants/specializations';
import { useToast } from '../../context/ToastContext';
import {
  formatCurrency,
  formatTime12h,
  getInitials,
  extractErrorMessage,
} from '../../utils/formatters';

export default function DoctorManagement() {
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();

  const [doctors, setDoctors] = useState([]);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [limit] = useState(10);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // View details modal state
  const [selectedDoctor, setSelectedDoctor] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // Edit doctor modal state
  const [editingDoctor, setEditingDoctor] = useState(null);
  const [editForm, setEditForm] = useState({});
  const [editErrors, setEditErrors] = useState({});
  const [savingEdit, setSavingEdit] = useState(false);

  // Toggle status confirmation state
  const [statusTarget, setStatusTarget] = useState(null);
  const [togglingStatusId, setTogglingStatusId] = useState(null);

  useEffect(() => {
    if (location.state?.successMessage) {
      toast.success(location.state.successMessage);
      navigate(location.pathname, { replace: true, state: {} });
    }
  }, [location, navigate, toast]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const fetchDoctors = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await getDoctors({
        page,
        limit,
        ...(debouncedSearch ? { search: debouncedSearch } : {}),
      });
      setDoctors(res?.data || []);
      setPagination({
        total: res?.total ?? res?.count ?? 0,
        totalPages: res?.totalPages ?? 1,
      });
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load doctors list.'));
    } finally {
      setLoading(false);
    }
  }, [page, limit, debouncedSearch]);

  useEffect(() => {
    fetchDoctors();
  }, [fetchDoctors]);

  const handleRowClick = async (doctor) => {
    setSelectedDoctor(doctor);
    setDetailLoading(true);
    try {
      const res = await getDoctorById(doctor._id);
      if (res?.data) {
        setSelectedDoctor(res.data);
      }
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Could not fetch full doctor details.'));
    } finally {
      setDetailLoading(false);
    }
  };

  const openEditModal = (e, doctor) => {
    e.stopPropagation();
    setEditingDoctor(doctor);
    setEditErrors({});
    setEditForm({
      name: doctor.userId?.name || '',
      email: doctor.userId?.email || '',
      phone: doctor.userId?.phone || '',
      specialization: doctor.specialization || '',
      qualification: doctor.qualification || '',
      experience: doctor.experience ?? 0,
      consultationFee: doctor.consultationFee ?? 0,
      appointmentDuration: doctor.appointmentDuration ?? 15,
      bio: doctor.bio || '',
      isActive: doctor.isActive !== false,
    });
  };

  const validateEditForm = () => {
    const nextErrors = {};
    if (!editForm.name?.trim()) nextErrors.name = 'Name is required.';
    if (!editForm.email?.trim() || !/^\S+@\S+\.\S+$/.test(editForm.email.trim())) {
      nextErrors.email = 'Valid email is required.';
    }
    if (!editForm.specialization?.trim()) {
      nextErrors.specialization = 'Specialization is required.';
    }
    if (!editForm.qualification?.trim()) {
      nextErrors.qualification = 'Qualification is required.';
    }
    if (editForm.experience === '' || Number(editForm.experience) < 0) {
      nextErrors.experience = 'Experience must be 0 or more.';
    }
    if (editForm.consultationFee === '' || Number(editForm.consultationFee) < 0) {
      nextErrors.consultationFee = 'Consultation fee must be 0 or more.';
    }
    setEditErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editingDoctor || !validateEditForm()) return;

    setSavingEdit(true);
    try {
      const payload = {
        name: editForm.name.trim(),
        email: editForm.email.trim(),
        phone: editForm.phone.trim(),
        specialization: editForm.specialization.trim(),
        qualification: editForm.qualification.trim(),
        experience: Number(editForm.experience),
        consultationFee: Number(editForm.consultationFee),
        appointmentDuration: Number(editForm.appointmentDuration) || 15,
        bio: editForm.bio.trim(),
        isActive: Boolean(editForm.isActive),
      };

      const res = await updateDoctor(editingDoctor._id, payload);
      const updated = res?.data;
      if (updated) {
        setDoctors((prev) =>
          prev.map((doc) => (doc._id === updated._id ? updated : doc))
        );
        if (selectedDoctor?._id === updated._id) {
          setSelectedDoctor(updated);
        }
      }
      toast.success('Doctor profile updated successfully.');
      setEditingDoctor(null);
    } catch (err) {
      const msg = extractErrorMessage(err, 'Failed to update doctor.');
      toast.error(msg);
      if (Array.isArray(err?.errors)) {
        const mapped = {};
        err.errors.forEach((item) => {
          if (item.field) mapped[item.field] = item.message;
        });
        setEditErrors((prev) => ({ ...prev, ...mapped }));
      }
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirmToggleStatus = async () => {
    if (!statusTarget) return;
    const targetId = statusTarget._id;
    const nextActive = !statusTarget.isActive;

    setTogglingStatusId(targetId);
    try {
      const res = await toggleDoctorStatus(targetId, nextActive);
      const updated = res?.data;
      setDoctors((prev) =>
        prev.map((doc) =>
          doc._id === targetId ? updated || { ...doc, isActive: nextActive } : doc
        )
      );
      if (selectedDoctor?._id === targetId) {
        setSelectedDoctor((prev) => ({ ...prev, isActive: nextActive }));
      }
      toast.success(
        `Dr. ${statusTarget.userId?.name || 'Doctor'} ${
          nextActive ? 'activated' : 'deactivated'
        } successfully.`
      );
      setStatusTarget(null);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to update doctor status.'));
    } finally {
      setTogglingStatusId(null);
    }
  };

  const columns = [
    {
      key: 'name',
      label: 'Name',
      render: (row) => {
        const name = row.userId?.name || 'Unknown Doctor';
        const avatar = row.profileImage || row.userId?.profileImage;
        return (
          <div className="flex items-center gap-3">
            {avatar ? (
              <img
                src={avatar}
                alt={name}
                className="h-10 w-10 rounded-full object-cover border border-slate-200"
              />
            ) : (
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-teal-100 text-xs font-bold text-teal-700">
                {getInitials(name)}
              </div>
            )}
            <div className="min-w-0">
              <p className="font-semibold text-slate-900 truncate">Dr. {name}</p>
              <p className="text-xs text-slate-500 truncate">{row.qualification || '—'}</p>
            </div>
          </div>
        );
      },
    },
    {
      key: 'specialization',
      label: 'Specialization',
      render: (row) => (
        <span className="inline-flex items-center rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
          {row.specialization || '—'}
        </span>
      ),
    },
    {
      key: 'experience',
      label: 'Experience',
      render: (row) => (
        <span className="font-medium text-slate-700 tabular-nums">
          {row.experience ?? 0} {Number(row.experience) === 1 ? 'yr' : 'yrs'}
        </span>
      ),
    },
    {
      key: 'consultationFee',
      label: 'Fee',
      render: (row) => (
        <span className="font-semibold text-slate-900 tabular-nums">
          {formatCurrency(row.consultationFee ?? 0)}
        </span>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => <Badge status={row.isActive !== false ? 'active' : 'inactive'} />,
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (row) => {
        const isActive = row.isActive !== false;
        const isToggling = togglingStatusId === row._id;
        return (
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={(e) => openEditModal(e, row)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
            >
              <Edit3 className="h-3.5 w-3.5 text-slate-500" />
              Edit
            </button>
            <button
              type="button"
              disabled={isToggling}
              onClick={(e) => {
                e.stopPropagation();
                setStatusTarget(row);
              }}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
                isActive
                  ? 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
              }`}
            >
              {isToggling ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Power className="h-3.5 w-3.5" />
              )}
              {isActive ? 'Deactivate' : 'Activate'}
            </button>
          </div>
        );
      },
    },
  ];

  return (
    <DashboardLayout
      title="Doctor Management"
      subtitle="View, search, edit, and manage practitioner availability"
      menuItems={ADMIN_MENU_ITEMS}
      actions={
        <button
          type="button"
          onClick={() => navigate('/admin/doctors/add')}
          className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2 text-xs sm:text-sm font-semibold text-white shadow-xs hover:bg-teal-700 transition-colors"
        >
          <UserPlus className="h-4 w-4" />
          Add Doctor
        </button>
      }
    >
      <div className="space-y-5">
        {/* Search & Controls */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <SearchBar
            value={search}
            onChange={setSearch}
            placeholder="Search by doctor name or specialization..."
            className="w-full sm:max-w-md"
          />
          <div className="flex items-center justify-between sm:justify-end gap-3">
            <span className="text-xs font-medium text-slate-500">
              {pagination.total} doctor{pagination.total === 1 ? '' : 's'} listed
            </span>
            <button
              type="button"
              onClick={() => navigate('/admin/doctors/add')}
              className="sm:hidden inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3 py-2 text-xs font-semibold text-white"
            >
              <UserPlus className="h-3.5 w-3.5" />
              Add Doctor
            </button>
          </div>
        </div>

        <ErrorAlert message={error} onRetry={fetchDoctors} />

        {/* Doctors DataTable */}
        <DataTable
          columns={columns}
          data={doctors}
          loading={loading}
          emptyMessage="No doctors found"
          emptyDescription={
            debouncedSearch
              ? 'Try clearing your search or searching a different specialization.'
              : 'Get started by adding your first doctor to MediQueue.'
          }
          emptyIcon={Stethoscope}
          onRowClick={handleRowClick}
        />

        <Pagination
          page={page}
          totalPages={pagination.totalPages}
          total={pagination.total}
          limit={limit}
          onPageChange={setPage}
        />
      </div>

      {/* Doctor Details Modal */}
      <Modal
        isOpen={Boolean(selectedDoctor)}
        onClose={() => setSelectedDoctor(null)}
        title={selectedDoctor ? `Dr. ${selectedDoctor.userId?.name || 'Doctor'}` : 'Doctor Details'}
        subtitle={selectedDoctor?.specialization}
        size="lg"
        footer={
          selectedDoctor && (
            <>
              <button
                type="button"
                onClick={(e) => {
                  const doc = selectedDoctor;
                  setSelectedDoctor(null);
                  openEditModal(e, doc);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Edit3 className="h-4 w-4" />
                Edit Profile
              </button>
              <button
                type="button"
                onClick={() => setSelectedDoctor(null)}
                className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700"
              >
                Close
              </button>
            </>
          )
        }
      >
        {selectedDoctor && (
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center gap-4 rounded-xl bg-slate-50 p-4 border border-slate-200">
              {selectedDoctor.profileImage || selectedDoctor.userId?.profileImage ? (
                <img
                  src={selectedDoctor.profileImage || selectedDoctor.userId?.profileImage}
                  alt={selectedDoctor.userId?.name}
                  className="h-16 w-16 rounded-full object-cover border border-slate-200"
                />
              ) : (
                <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-teal-100 text-lg font-bold text-teal-700">
                  {getInitials(selectedDoctor.userId?.name || 'D')}
                </div>
              )}
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-bold text-slate-900">
                    Dr. {selectedDoctor.userId?.name || 'Unknown'}
                  </h3>
                  <Badge status={selectedDoctor.isActive !== false ? 'active' : 'inactive'} />
                </div>
                <p className="text-sm font-medium text-teal-700">{selectedDoctor.specialization}</p>
                <p className="text-xs text-slate-500 mt-0.5">{selectedDoctor.qualification}</p>
              </div>
              <div className="text-left sm:text-right">
                <p className="text-xs text-slate-500">Consultation Fee</p>
                <p className="text-lg font-bold text-slate-900">
                  {formatCurrency(selectedDoctor.consultationFee ?? 0)}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 p-3">
                <Mail className="h-4 w-4 text-slate-400" />
                <div className="min-w-0">
                  <p className="text-xs text-slate-500">Email</p>
                  <p className="font-medium text-slate-800 truncate">
                    {selectedDoctor.userId?.email || '—'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 p-3">
                <Phone className="h-4 w-4 text-slate-400" />
                <div>
                  <p className="text-xs text-slate-500">Phone</p>
                  <p className="font-medium text-slate-800">
                    {selectedDoctor.userId?.phone || 'Not provided'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 p-3">
                <Award className="h-4 w-4 text-slate-400" />
                <div>
                  <p className="text-xs text-slate-500">Experience</p>
                  <p className="font-medium text-slate-800">
                    {selectedDoctor.experience ?? 0} years
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 p-3">
                <Clock className="h-4 w-4 text-slate-400" />
                <div>
                  <p className="text-xs text-slate-500">Slot Duration</p>
                  <p className="font-medium text-slate-800">
                    {selectedDoctor.appointmentDuration ?? 15} minutes
                  </p>
                </div>
              </div>
            </div>

            {selectedDoctor.bio && (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                  Biography
                </p>
                <p className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700 leading-relaxed">
                  {selectedDoctor.bio}
                </p>
              </div>
            )}

            <div>
              <div className="flex items-center justify-between mb-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5" />
                  Weekly Schedule
                </p>
                {detailLoading && <Loader2 className="h-4 w-4 animate-spin text-teal-600" />}
              </div>
              {Array.isArray(selectedDoctor.schedules) && selectedDoctor.schedules.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {selectedDoctor.schedules.map((sch) => (
                    <div
                      key={sch._id}
                      className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs"
                    >
                      <span className="font-semibold text-slate-800">
                        {DAYS_OF_WEEK[sch.dayOfWeek] || `Day ${sch.dayOfWeek}`}
                      </span>
                      {sch.isAvailable ? (
                        <span className="text-teal-700 font-medium">
                          {formatTime12h(sch.startTime)} – {formatTime12h(sch.endTime)}
                        </span>
                      ) : (
                        <span className="text-slate-400">Unavailable</span>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="rounded-xl border border-dashed border-slate-200 p-3 text-xs text-slate-500">
                  No weekly schedule configured yet.
                </p>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Edit Doctor Modal */}
      <Modal
        isOpen={Boolean(editingDoctor)}
        onClose={() => !savingEdit && setEditingDoctor(null)}
        title="Edit Doctor Profile"
        subtitle={editingDoctor ? `Updating Dr. ${editingDoctor.userId?.name || ''}` : ''}
        size="lg"
        footer={
          <>
            <button
              type="button"
              disabled={savingEdit}
              onClick={() => setEditingDoctor(null)}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="edit-doctor-form"
              disabled={savingEdit}
              className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-60"
            >
              {savingEdit && <Loader2 className="h-4 w-4 animate-spin" />}
              Save Changes
            </button>
          </>
        }
      >
        <form id="edit-doctor-form" onSubmit={handleSaveEdit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name *</label>
              <input
                type="text"
                value={editForm.name || ''}
                onChange={(e) => setEditForm((p) => ({ ...p, name: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
              />
              {editErrors.name && <p className="mt-1 text-xs text-rose-600">{editErrors.name}</p>}
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Email *</label>
              <input
                type="email"
                value={editForm.email || ''}
                onChange={(e) => setEditForm((p) => ({ ...p, email: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
              />
              {editErrors.email && <p className="mt-1 text-xs text-rose-600">{editErrors.email}</p>}
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Phone</label>
              <input
                type="text"
                value={editForm.phone || ''}
                onChange={(e) => setEditForm((p) => ({ ...p, phone: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Specialization *
              </label>
              <select
                value={
                  DOCTOR_SPECIALIZATIONS.includes(editForm.specialization)
                    ? editForm.specialization
                    : '__custom__'
                }
                onChange={(e) => {
                  const val = e.target.value;
                  setEditForm((p) => ({
                    ...p,
                    specialization: val === '__custom__' ? '' : val,
                  }));
                }}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
              >
                {DOCTOR_SPECIALIZATIONS.map((spec) => (
                  <option key={spec} value={spec}>
                    {spec}
                  </option>
                ))}
                <option value="__custom__">Other / Custom</option>
              </select>
              {!DOCTOR_SPECIALIZATIONS.includes(editForm.specialization) && (
                <input
                  type="text"
                  placeholder="Enter specialization"
                  value={editForm.specialization || ''}
                  onChange={(e) =>
                    setEditForm((p) => ({ ...p, specialization: e.target.value }))
                  }
                  className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none"
                />
              )}
              {editErrors.specialization && (
                <p className="mt-1 text-xs text-rose-600">{editErrors.specialization}</p>
              )}
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Qualification *
              </label>
              <input
                type="text"
                value={editForm.qualification || ''}
                onChange={(e) => setEditForm((p) => ({ ...p, qualification: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
              />
              {editErrors.qualification && (
                <p className="mt-1 text-xs text-rose-600">{editErrors.qualification}</p>
              )}
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Experience (years) *
              </label>
              <input
                type="number"
                min="0"
                step="0.5"
                value={editForm.experience ?? ''}
                onChange={(e) => setEditForm((p) => ({ ...p, experience: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
              />
              {editErrors.experience && (
                <p className="mt-1 text-xs text-rose-600">{editErrors.experience}</p>
              )}
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Consultation Fee (₹) *
              </label>
              <input
                type="number"
                min="0"
                value={editForm.consultationFee ?? ''}
                onChange={(e) =>
                  setEditForm((p) => ({ ...p, consultationFee: e.target.value }))
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
              />
              {editErrors.consultationFee && (
                <p className="mt-1 text-xs text-rose-600">{editErrors.consultationFee}</p>
              )}
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Slot Duration (mins)
              </label>
              <select
                value={editForm.appointmentDuration ?? 15}
                onChange={(e) =>
                  setEditForm((p) => ({ ...p, appointmentDuration: Number(e.target.value) }))
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
              >
                {APPOINTMENT_DURATIONS.map((mins) => (
                  <option key={mins} value={mins}>
                    {mins} minutes
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Bio</label>
            <textarea
              rows={3}
              maxLength={1000}
              value={editForm.bio || ''}
              onChange={(e) => setEditForm((p) => ({ ...p, bio: e.target.value }))}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
            />
          </div>
        </form>
      </Modal>

      {/* Toggle Status Confirmation */}
      <ConfirmDialog
        isOpen={Boolean(statusTarget)}
        onClose={() => setStatusTarget(null)}
        onConfirm={handleConfirmToggleStatus}
        loading={Boolean(togglingStatusId)}
        title={statusTarget?.isActive ? 'Deactivate Doctor' : 'Activate Doctor'}
        message={
          statusTarget?.isActive
            ? `Deactivating Dr. ${
                statusTarget?.userId?.name || 'this doctor'
              } will prevent new bookings and queue check-ins. Continue?`
            : `Reactivate Dr. ${statusTarget?.userId?.name || 'this doctor'} so they can accept appointments?`
        }
        confirmText={statusTarget?.isActive ? 'Deactivate' : 'Activate'}
        confirmVariant={statusTarget?.isActive ? 'danger' : 'primary'}
      />
    </DashboardLayout>
  );
}
