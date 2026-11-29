import { useState, useEffect, useCallback } from 'react';
import {
  UserPlus,
  UserCheck,
  Power,
  Mail,
  Phone,
  Eye,
  EyeOff,
  Loader2,
  Info,
  RefreshCw,
} from 'lucide-react';
import {
  DashboardLayout,
  ADMIN_MENU_ITEMS,
  DataTable,
  SearchBar,
  Modal,
  Badge,
  ErrorAlert,
  ConfirmDialog,
} from '../../components';
import {
  getReceptionists,
  createReceptionist,
  toggleReceptionistStatus,
} from '../../services/userService';
import { getAdminDashboard } from '../../services/dashboardService';
import { useToast } from '../../context/ToastContext';
import { formatDate, getInitials, extractErrorMessage } from '../../utils/formatters';

const INITIAL_FORM = {
  name: '',
  email: '',
  phone: '',
  password: '',
  gender: '',
  address: '',
};

export default function ReceptionistManagement() {
  const toast = useToast();

  const [receptionists, setReceptionists] = useState([]);
  const [totalServerCount, setTotalServerCount] = useState(null);
  const [dataSource, setDataSource] = useState('server');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Add receptionist modal state
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [form, setForm] = useState(INITIAL_FORM);
  const [formErrors, setFormErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  // Toggle status confirmation state
  const [statusTarget, setStatusTarget] = useState(null);
  const [togglingId, setTogglingId] = useState(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);

  const loadReceptionists = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [listRes, dashRes] = await Promise.all([
        getReceptionists(debouncedSearch ? { search: debouncedSearch } : {}),
        getAdminDashboard().catch(() => null),
      ]);

      setReceptionists(Array.isArray(listRes?.data) ? listRes.data : []);
      setDataSource(listRes?.source || 'server');

      const dashCount = dashRes?.data?.totalReceptionists;
      if (typeof dashCount === 'number') {
        setTotalServerCount(dashCount);
      }
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load receptionists list.'));
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch]);

  useEffect(() => {
    loadReceptionists();
  }, [loadReceptionists]);

  const openAddModal = () => {
    setForm(INITIAL_FORM);
    setFormErrors({});
    setSubmitError('');
    setShowPassword(false);
    setAddModalOpen(true);
  };

  const handleFieldChange = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (formErrors[field]) {
      setFormErrors((prev) => ({ ...prev, [field]: '' }));
    }
  };

  const validateForm = () => {
    const nextErrors = {};
    if (!form.name.trim()) {
      nextErrors.name = 'Full name is required.';
    } else if (form.name.trim().length > 100) {
      nextErrors.name = 'Name cannot exceed 100 characters.';
    }

    if (!form.email.trim()) {
      nextErrors.email = 'Email address is required.';
    } else if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) {
      nextErrors.email = 'Enter a valid email address.';
    }

    if (!form.phone.trim()) {
      nextErrors.phone = 'Phone number is required.';
    } else if (form.phone.trim().length < 7 || form.phone.trim().length > 20) {
      nextErrors.phone = 'Phone number must be between 7 and 20 characters.';
    } else if (!/^[+\d\s()-]+$/.test(form.phone.trim())) {
      nextErrors.phone = 'Phone number contains invalid characters.';
    }

    if (!form.password) {
      nextErrors.password = 'Temporary password is required.';
    } else if (form.password.length < 6) {
      nextErrors.password = 'Password must be at least 6 characters.';
    }

    setFormErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleCreateReceptionist = async (e) => {
    e.preventDefault();
    setSubmitError('');
    if (!validateForm()) return;

    setSubmitting(true);
    try {
      const payload = {
        name: form.name.trim(),
        email: form.email.trim().toLowerCase(),
        phone: form.phone.trim(),
        password: form.password,
        ...(form.gender ? { gender: form.gender } : {}),
        ...(form.address.trim() ? { address: form.address.trim() } : {}),
      };

      const res = await createReceptionist(payload);
      const createdUser = res?.data?.user || res?.data;

      if (createdUser) {
        setReceptionists((prev) => {
          const exists = prev.some((u) => u._id === createdUser._id);
          return exists ? prev : [createdUser, ...prev];
        });
      }
      if (typeof totalServerCount === 'number') {
        setTotalServerCount((prev) => prev + 1);
      }

      toast.success(`Receptionist account created for ${payload.name}.`);
      setAddModalOpen(false);
    } catch (err) {
      const message = extractErrorMessage(err, 'Failed to create receptionist account.');
      setSubmitError(message);

      const validationErrors = err?.response?.data?.errors || err?.errors;
      if (Array.isArray(validationErrors)) {
        const mapped = {};
        validationErrors.forEach((item) => {
          const field = item?.field || item?.path;
          if (field) mapped[field] = item.message || item.msg;
        });
        setFormErrors((prev) => ({ ...prev, ...mapped }));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmToggleStatus = async () => {
    if (!statusTarget) return;
    const nextStatus = statusTarget.isActive === false;
    setTogglingId(statusTarget._id);

    try {
      const res = await toggleReceptionistStatus(statusTarget, nextStatus);
      const updated = res?.data || { ...statusTarget, isActive: nextStatus };
      setReceptionists((prev) =>
        prev.map((item) => (item._id === statusTarget._id ? updated : item))
      );
      toast.success(
        `${statusTarget.name} marked as ${nextStatus ? 'active' : 'inactive'}.`
      );
      setStatusTarget(null);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Could not update receptionist status.'));
    } finally {
      setTogglingId(null);
    }
  };

  const columns = [
    {
      key: 'name',
      label: 'Name',
      render: (row) => (
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-700">
            {getInitials(row.name)}
          </div>
          <div className="min-w-0">
            <p className="font-semibold text-slate-900 truncate">{row.name || 'Staff'}</p>
            <p className="text-xs text-slate-500">
              {row.createdAt ? `Added ${formatDate(row.createdAt)}` : 'Front-desk Staff'}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: 'email',
      label: 'Email',
      render: (row) => (
        <span className="inline-flex items-center gap-1.5 text-sm text-slate-700">
          <Mail className="h-3.5 w-3.5 text-slate-400" />
          {row.email || '—'}
        </span>
      ),
    },
    {
      key: 'phone',
      label: 'Phone',
      render: (row) => (
        <span className="inline-flex items-center gap-1.5 text-sm text-slate-700 whitespace-nowrap">
          <Phone className="h-3.5 w-3.5 text-slate-400" />
          {row.phone || '—'}
        </span>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => <Badge status={row.isActive !== false} />,
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (row) => {
        const isActive = row.isActive !== false;
        return (
          <button
            type="button"
            disabled={togglingId === row._id}
            onClick={(e) => {
              e.stopPropagation();
              setStatusTarget(row);
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
              isActive
                ? 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
            }`}
          >
            <Power className="h-3.5 w-3.5" />
            {isActive ? 'Deactivate' : 'Activate'}
          </button>
        );
      },
    },
  ];

  return (
    <DashboardLayout
      title="Receptionist Management"
      subtitle="Create front-desk staff accounts and monitor receptionist access"
      menuItems={ADMIN_MENU_ITEMS}
      actions={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadReceptionists}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-teal-700 transition-colors"
          >
            <UserPlus className="h-4 w-4" />
            Add Receptionist
          </button>
        </div>
      }
    >
      <div className="space-y-5">
        {dataSource === 'local' && !loading && (
          <div className="flex items-start gap-3 rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3 text-sky-900">
            <Info className="h-5 w-5 shrink-0 text-sky-600 mt-0.5" />
            <div className="text-xs leading-relaxed">
              <p className="font-semibold">
                Receptionist accounts created here register live via{' '}
                <code className="font-mono">/api/auth/create-staff</code>.
              </p>
              <p className="mt-0.5 text-sky-800">
                Because the backend <code className="font-mono">/api/users</code> directory route
                is not yet mounted, newly added receptionists are tracked locally in this browser
                alongside the clinic summary count.
              </p>
            </div>
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <SearchBar
            value={search}
            onChange={setSearch}
            placeholder="Search receptionists by name, email, or phone..."
            className="w-full sm:max-w-md"
          />

          <div className="flex flex-wrap items-center gap-2">
            {totalServerCount !== null && (
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 shadow-xs">
                <UserCheck className="h-4 w-4 text-teal-600" />
                Active in clinic: <strong className="text-slate-900">{totalServerCount}</strong>
              </span>
            )}
          </div>
        </div>

        <ErrorAlert message={error} onRetry={loadReceptionists} />

        <DataTable
          columns={columns}
          data={receptionists}
          loading={loading}
          emptyMessage="No receptionists listed yet."
          emptyDescription='Click "Add Receptionist" above to create a new front-desk staff account.'
        />
      </div>

      {/* Add Receptionist Modal */}
      <Modal
        isOpen={addModalOpen}
        onClose={() => !submitting && setAddModalOpen(false)}
        title="Add Receptionist"
        subtitle="Create a front-desk receptionist login account"
        size="md"
        footer={
          <>
            <button
              type="button"
              disabled={submitting}
              onClick={() => setAddModalOpen(false)}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="add-receptionist-form"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {submitting ? 'Creating...' : 'Create Receptionist'}
            </button>
          </>
        }
      >
        <form id="add-receptionist-form" onSubmit={handleCreateReceptionist} className="space-y-4">
          <ErrorAlert message={submitError} />

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Full Name *
            </label>
            <input
              type="text"
              placeholder="e.g., Priya Nair"
              value={form.name}
              onChange={(e) => handleFieldChange('name', e.target.value)}
              className={`w-full rounded-xl border px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 ${
                formErrors.name
                  ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-500/20'
                  : 'border-slate-200 focus:border-teal-500 focus:ring-teal-500/20'
              }`}
            />
            {formErrors.name && (
              <p className="mt-1 text-xs text-rose-600">{formErrors.name}</p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Email Address *
              </label>
              <input
                type="email"
                placeholder="desk@mediqueue.clinic"
                value={form.email}
                onChange={(e) => handleFieldChange('email', e.target.value)}
                className={`w-full rounded-xl border px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 ${
                  formErrors.email
                    ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-500/20'
                    : 'border-slate-200 focus:border-teal-500 focus:ring-teal-500/20'
                }`}
              />
              {formErrors.email && (
                <p className="mt-1 text-xs text-rose-600">{formErrors.email}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Phone Number *
              </label>
              <input
                type="tel"
                placeholder="+91 98765 43210"
                value={form.phone}
                onChange={(e) => handleFieldChange('phone', e.target.value)}
                className={`w-full rounded-xl border px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 ${
                  formErrors.phone
                    ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-500/20'
                    : 'border-slate-200 focus:border-teal-500 focus:ring-teal-500/20'
                }`}
              />
              {formErrors.phone && (
                <p className="mt-1 text-xs text-rose-600">{formErrors.phone}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Temporary Password *
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Min 6 characters"
                  value={form.password}
                  onChange={(e) => handleFieldChange('password', e.target.value)}
                  className={`w-full rounded-xl border px-3.5 py-2.5 pr-10 text-sm focus:outline-none focus:ring-2 ${
                    formErrors.password
                      ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-500/20'
                      : 'border-slate-200 focus:border-teal-500 focus:ring-teal-500/20'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((p) => !p)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {formErrors.password && (
                <p className="mt-1 text-xs text-rose-600">{formErrors.password}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Gender (optional)
              </label>
              <select
                value={form.gender}
                onChange={(e) => handleFieldChange('gender', e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
              >
                <option value="">Prefer not to say</option>
                <option value="female">Female</option>
                <option value="male">Male</option>
                <option value="other">Other</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Address (optional)
            </label>
            <input
              type="text"
              placeholder="Staff address or desk location"
              value={form.address}
              onChange={(e) => handleFieldChange('address', e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
            />
          </div>
        </form>
      </Modal>

      {/* Toggle Status Confirmation */}
      <ConfirmDialog
        isOpen={Boolean(statusTarget)}
        onClose={() => setStatusTarget(null)}
        onConfirm={handleConfirmToggleStatus}
        loading={Boolean(togglingId)}
        title={
          statusTarget?.isActive === false
            ? 'Activate Receptionist'
            : 'Deactivate Receptionist'
        }
        message={
          statusTarget?.isActive === false
            ? `Restore portal access for ${statusTarget?.name}?`
            : `Deactivate ${statusTarget?.name}'s receptionist account?`
        }
        confirmText={statusTarget?.isActive === false ? 'Activate' : 'Deactivate'}
        confirmVariant={statusTarget?.isActive === false ? 'primary' : 'danger'}
      />
    </DashboardLayout>
  );
}
