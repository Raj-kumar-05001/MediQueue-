import { useState, useEffect, useCallback } from 'react';
import {
  Building2,
  Clock,
  Bell,
  Save,
  RotateCcw,
  Copy,
  Loader2,
  Info,
  Mail,
  Phone,
  MapPin,
} from 'lucide-react';
import {
  DashboardLayout,
  ADMIN_MENU_ITEMS,
  ErrorAlert,
  ConfirmDialog,
  LoadingSpinner,
} from '../../components';
import { APPOINTMENT_DURATIONS } from '../../constants/specializations';
import {
  DEFAULT_CLINIC_SETTINGS,
  getClinicSettings,
  saveClinicSettings,
} from '../../services/settingsService';
import { useToast } from '../../context/ToastContext';
import { extractErrorMessage } from '../../utils/formatters';

const NOTIFICATION_TOGGLES = [
  {
    key: 'emailBookingConfirmations',
    title: 'Booking Confirmation Emails',
    description: 'Send email confirmation whenever an appointment is scheduled or rescheduled.',
  },
  {
    key: 'emailAppointmentReminders',
    title: 'Appointment Reminder Emails',
    description: 'Notify patients via email ahead of their scheduled consultation time.',
  },
  {
    key: 'smsQueueAlerts',
    title: 'SMS Turn & Queue Alerts',
    description: 'Text patients when they are next in line or called to a consultation room.',
  },
  {
    key: 'inAppQueueAlerts',
    title: 'Real-Time Dashboard Alerts',
    description: 'Show live browser updates for queue check-ins, calls, and completed visits.',
  },
  {
    key: 'cancellationAlerts',
    title: 'Cancellation & No-Show Alerts',
    description: 'Alert doctors and front-desk staff when an appointment is cancelled or missed.',
  },
  {
    key: 'dailySummaryReport',
    title: 'End-of-Day Admin Summary',
    description: 'Compile daily clinic attendance and revenue summary notifications.',
  },
];

function cloneSettings(source) {
  return {
    clinicInfo: { ...(source?.clinicInfo || DEFAULT_CLINIC_SETTINGS.clinicInfo) },
    workingHours: (source?.workingHours || DEFAULT_CLINIC_SETTINGS.workingHours).map((d) => ({
      ...d,
    })),
    notifications: { ...(source?.notifications || DEFAULT_CLINIC_SETTINGS.notifications) },
  };
}

export default function AdminSettings() {
  const toast = useToast();

  const [settings, setSettings] = useState(() => cloneSettings(DEFAULT_CLINIC_SETTINGS));
  const [dataSource, setDataSource] = useState('local');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [resetDialogOpen, setResetDialogOpen] = useState(false);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await getClinicSettings();
      setSettings(cloneSettings(res?.data || DEFAULT_CLINIC_SETTINGS));
      setDataSource(res?.source || 'local');
      setHasUnsavedChanges(false);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load clinic settings.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const updateClinicField = (field, value) => {
    setSettings((prev) => ({
      ...prev,
      clinicInfo: {
        ...prev.clinicInfo,
        [field]: value,
      },
    }));
    setHasUnsavedChanges(true);
    if (fieldErrors[field]) {
      setFieldErrors((prev) => ({ ...prev, [field]: '' }));
    }
  };

  const updateDayHour = (dayIndex, field, value) => {
    setSettings((prev) => ({
      ...prev,
      workingHours: prev.workingHours.map((entry, idx) =>
        idx === dayIndex ? { ...entry, [field]: value } : entry
      ),
    }));
    setHasUnsavedChanges(true);
    if (fieldErrors[`day-${dayIndex}`]) {
      setFieldErrors((prev) => ({ ...prev, [`day-${dayIndex}`]: '' }));
    }
  };

  const copyMondayToWeekdays = () => {
    const monday = settings.workingHours.find((item) => item.day === 'Monday');
    if (!monday) return;
    const weekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
    setSettings((prev) => ({
      ...prev,
      workingHours: prev.workingHours.map((entry) =>
        weekdays.includes(entry.day)
          ? {
              ...entry,
              isOpen: monday.isOpen,
              openTime: monday.openTime,
              closeTime: monday.closeTime,
              breakStart: monday.breakStart,
              breakEnd: monday.breakEnd,
            }
          : entry
      ),
    }));
    setHasUnsavedChanges(true);
    toast.info('Monday schedule applied to Monday–Friday.');
  };

  const toggleNotification = (key) => {
    setSettings((prev) => ({
      ...prev,
      notifications: {
        ...prev.notifications,
        [key]: !prev.notifications[key],
      },
    }));
    setHasUnsavedChanges(true);
  };

  const validateSettings = () => {
    const nextErrors = {};
    const { name, address, phone, email } = settings.clinicInfo;

    if (!name?.trim()) nextErrors.name = 'Clinic name is required.';
    if (!address?.trim()) nextErrors.address = 'Clinic address is required.';
    if (!phone?.trim()) {
      nextErrors.phone = 'Contact phone is required.';
    } else if (!/^[+\d\s()-]{7,20}$/.test(phone.trim())) {
      nextErrors.phone = 'Enter a valid clinic phone number.';
    }
    if (!email?.trim()) {
      nextErrors.email = 'Clinic email is required.';
    } else if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      nextErrors.email = 'Enter a valid clinic email address.';
    }

    settings.workingHours.forEach((day, idx) => {
      if (!day.isOpen) return;
      if (!day.openTime || !day.closeTime) {
        nextErrors[`day-${idx}`] = `${day.day}: open and close times are required.`;
        return;
      }
      if (day.closeTime <= day.openTime) {
        nextErrors[`day-${idx}`] = `${day.day}: closing time must be after opening time.`;
        return;
      }
      if ((day.breakStart && !day.breakEnd) || (!day.breakStart && day.breakEnd)) {
        nextErrors[`day-${idx}`] = `${day.day}: provide both break start and end, or leave both blank.`;
        return;
      }
      if (day.breakStart && day.breakEnd) {
        if (day.breakEnd <= day.breakStart) {
          nextErrors[`day-${idx}`] = `${day.day}: break end must be after break start.`;
        } else if (day.breakStart < day.openTime || day.breakEnd > day.closeTime) {
          nextErrors[`day-${idx}`] = `${day.day}: break must fall within clinic open hours.`;
        }
      }
    });

    setFieldErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!validateSettings()) {
      toast.error('Please fix the highlighted settings errors before saving.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      const normalized = {
        ...settings,
        clinicInfo: {
          ...settings.clinicInfo,
          name: settings.clinicInfo.name.trim(),
          address: settings.clinicInfo.address.trim(),
          phone: settings.clinicInfo.phone.trim(),
          email: settings.clinicInfo.email.trim(),
          tagline: settings.clinicInfo.tagline?.trim() || '',
          defaultAppointmentDuration:
            Number(settings.clinicInfo.defaultAppointmentDuration) || 15,
        },
        notifications: {
          ...settings.notifications,
          reminderLeadHours: Number(settings.notifications.reminderLeadHours) || 2,
        },
      };

      const res = await saveClinicSettings(normalized);
      setSettings(cloneSettings(res?.data || normalized));
      setDataSource(res?.source || 'local');
      setHasUnsavedChanges(false);
      toast.success(
        res?.source === 'server'
          ? 'Clinic settings saved to server.'
          : 'Clinic settings saved successfully.'
      );
    } catch (err) {
      const msg = extractErrorMessage(err, 'Failed to save clinic settings.');
      setError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmReset = async () => {
    const defaults = cloneSettings(DEFAULT_CLINIC_SETTINGS);
    setSettings(defaults);
    setFieldErrors({});
    setResetDialogOpen(false);
    try {
      const res = await saveClinicSettings(defaults);
      setDataSource(res?.source || 'local');
      setHasUnsavedChanges(false);
      toast.success('Settings restored to clinic defaults.');
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Could not persist default settings.'));
    }
  };

  return (
    <DashboardLayout
      title="Clinic Settings"
      subtitle="Configure clinic profile, weekly operating hours, and notification rules"
      menuItems={ADMIN_MENU_ITEMS}
      actions={
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={loading || saving}
            onClick={() => setResetDialogOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Defaults
          </button>
          <button
            type="submit"
            form="admin-settings-form"
            disabled={loading || saving}
            className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-teal-700 disabled:opacity-60"
          >
            {saving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Save className="h-3.5 w-3.5" />
            )}
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      }
    >
      {loading ? (
        <LoadingSpinner label="Loading clinic preferences..." />
      ) : (
        <form id="admin-settings-form" onSubmit={handleSave} className="space-y-6">
          <ErrorAlert message={error} onRetry={loadSettings} />

          {dataSource === 'local' && (
            <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-amber-900">
              <Info className="h-5 w-5 shrink-0 text-amber-600 mt-0.5" />
              <p className="text-xs leading-relaxed">
                Clinic settings are currently stored in browser preferences (
                <code className="font-mono">localStorage</code>) and will automatically sync when
                a backend <code className="font-mono">/api/settings</code> endpoint is enabled.
              </p>
            </div>
          )}

          {/* Clinic Info Card */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-5">
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-600">
                  <Building2 className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900">Clinic Information</h2>
                  <p className="text-xs text-slate-500">
                    Public identity, contact channels, and default appointment configuration
                  </p>
                </div>
              </div>
              {hasUnsavedChanges && (
                <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-semibold text-amber-800">
                  Unsaved changes
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Clinic Name *
                </label>
                <input
                  type="text"
                  value={settings.clinicInfo.name}
                  onChange={(e) => updateClinicField('name', e.target.value)}
                  className={`w-full rounded-xl border px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 ${
                    fieldErrors.name
                      ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-500/20'
                      : 'border-slate-200 focus:border-teal-500 focus:ring-teal-500/20'
                  }`}
                />
                {fieldErrors.name && (
                  <p className="mt-1 text-xs text-rose-600">{fieldErrors.name}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Clinic Tagline
                </label>
                <input
                  type="text"
                  value={settings.clinicInfo.tagline || ''}
                  onChange={(e) => updateClinicField('tagline', e.target.value)}
                  placeholder="Smart Appointment & Live Queue Management"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  <span className="inline-flex items-center gap-1">
                    <Phone className="h-3.5 w-3.5 text-slate-400" />
                    Contact Phone *
                  </span>
                </label>
                <input
                  type="tel"
                  value={settings.clinicInfo.phone}
                  onChange={(e) => updateClinicField('phone', e.target.value)}
                  className={`w-full rounded-xl border px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 ${
                    fieldErrors.phone
                      ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-500/20'
                      : 'border-slate-200 focus:border-teal-500 focus:ring-teal-500/20'
                  }`}
                />
                {fieldErrors.phone && (
                  <p className="mt-1 text-xs text-rose-600">{fieldErrors.phone}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  <span className="inline-flex items-center gap-1">
                    <Mail className="h-3.5 w-3.5 text-slate-400" />
                    Clinic Email *
                  </span>
                </label>
                <input
                  type="email"
                  value={settings.clinicInfo.email}
                  onChange={(e) => updateClinicField('email', e.target.value)}
                  className={`w-full rounded-xl border px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 ${
                    fieldErrors.email
                      ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-500/20'
                      : 'border-slate-200 focus:border-teal-500 focus:ring-teal-500/20'
                  }`}
                />
                {fieldErrors.email && (
                  <p className="mt-1 text-xs text-rose-600">{fieldErrors.email}</p>
                )}
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-slate-400" />
                    Clinic Address *
                  </span>
                </label>
                <textarea
                  rows={2}
                  value={settings.clinicInfo.address}
                  onChange={(e) => updateClinicField('address', e.target.value)}
                  className={`w-full rounded-xl border px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 ${
                    fieldErrors.address
                      ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-500/20'
                      : 'border-slate-200 focus:border-teal-500 focus:ring-teal-500/20'
                  }`}
                />
                {fieldErrors.address && (
                  <p className="mt-1 text-xs text-rose-600">{fieldErrors.address}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Default Appointment Slot Duration
                </label>
                <select
                  value={settings.clinicInfo.defaultAppointmentDuration}
                  onChange={(e) =>
                    updateClinicField('defaultAppointmentDuration', Number(e.target.value))
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                >
                  {APPOINTMENT_DURATIONS.map((mins) => (
                    <option key={mins} value={mins}>
                      {mins} minutes
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </section>

          {/* Working Hours Section */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                  <Clock className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900">Clinic Working Hours</h2>
                  <p className="text-xs text-slate-500">
                    Set daily opening windows and optional midday break periods
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={copyMondayToWeekdays}
                className="inline-flex items-center gap-1.5 self-start sm:self-auto rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                <Copy className="h-3.5 w-3.5 text-teal-600" />
                Copy Monday to Mon–Fri
              </button>
            </div>

            <div className="divide-y divide-slate-100">
              {settings.workingHours.map((day, idx) => {
                const dayErr = fieldErrors[`day-${idx}`];
                return (
                  <div key={day.day} className="py-3.5">
                    <div className="grid grid-cols-1 gap-3 lg:grid-cols-12 lg:items-center">
                      <div className="flex items-center justify-between lg:col-span-3">
                        <span className="text-sm font-semibold text-slate-900">{day.day}</span>
                        <label className="inline-flex cursor-pointer items-center gap-2">
                          <input
                            type="checkbox"
                            checked={Boolean(day.isOpen)}
                            onChange={(e) => updateDayHour(idx, 'isOpen', e.target.checked)}
                            className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                          />
                          <span
                            className={`text-xs font-semibold ${
                              day.isOpen ? 'text-emerald-700' : 'text-slate-400'
                            }`}
                          >
                            {day.isOpen ? 'Open' : 'Closed'}
                          </span>
                        </label>
                      </div>

                      {day.isOpen ? (
                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:col-span-9">
                          <div>
                            <label className="block text-[11px] font-medium text-slate-500 mb-1">
                              Opens
                            </label>
                            <input
                              type="time"
                              value={day.openTime || ''}
                              onChange={(e) => updateDayHour(idx, 'openTime', e.target.value)}
                              className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-teal-500 focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium text-slate-500 mb-1">
                              Closes
                            </label>
                            <input
                              type="time"
                              value={day.closeTime || ''}
                              onChange={(e) => updateDayHour(idx, 'closeTime', e.target.value)}
                              className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-teal-500 focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium text-slate-500 mb-1">
                              Break Start (opt)
                            </label>
                            <input
                              type="time"
                              value={day.breakStart || ''}
                              onChange={(e) => updateDayHour(idx, 'breakStart', e.target.value)}
                              className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-teal-500 focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium text-slate-500 mb-1">
                              Break End (opt)
                            </label>
                            <input
                              type="time"
                              value={day.breakEnd || ''}
                              onChange={(e) => updateDayHour(idx, 'breakEnd', e.target.value)}
                              className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-teal-500 focus:outline-none"
                            />
                          </div>
                        </div>
                      ) : (
                        <div className="lg:col-span-9 text-xs italic text-slate-400">
                          Clinic closed — no slots scheduled on {day.day}
                        </div>
                      )}
                    </div>
                    {dayErr && <p className="mt-1.5 text-xs text-rose-600">{dayErr}</p>}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Notification Preferences Section */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
                  <Bell className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Notification Preferences
                  </h2>
                  <p className="text-xs text-slate-500">
                    Control automated alerts across patients, doctors, and clinic admins
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <label
                  htmlFor="reminder-lead-hours"
                  className="text-xs font-semibold text-slate-700"
                >
                  Reminder Lead Time:
                </label>
                <select
                  id="reminder-lead-hours"
                  value={settings.notifications.reminderLeadHours ?? 2}
                  onChange={(e) => {
                    setSettings((prev) => ({
                      ...prev,
                      notifications: {
                        ...prev.notifications,
                        reminderLeadHours: Number(e.target.value),
                      },
                    }));
                    setHasUnsavedChanges(true);
                  }}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus:border-teal-500 focus:outline-none"
                >
                  <option value={1}>1 hour before</option>
                  <option value={2}>2 hours before</option>
                  <option value={4}>4 hours before</option>
                  <option value={12}>12 hours before</option>
                  <option value={24}>24 hours before</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {NOTIFICATION_TOGGLES.map((item) => {
                const enabled = Boolean(settings.notifications[item.key]);
                return (
                  <label
                    key={item.key}
                    className={`flex cursor-pointer items-start justify-between gap-4 rounded-xl border p-4 transition-colors ${
                      enabled
                        ? 'border-teal-200 bg-teal-50/40'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{item.title}</p>
                      <p className="mt-0.5 text-xs text-slate-500">{item.description}</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={enabled}
                      onChange={() => toggleNotification(item.key)}
                      className="mt-1 h-4 w-4 shrink-0 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                    />
                  </label>
                );
              })}
            </div>

            <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
              <button
                type="button"
                disabled={saving}
                onClick={loadSettings}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                Discard Changes
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-teal-700 disabled:opacity-60"
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                {saving ? 'Saving Settings...' : 'Save Settings'}
              </button>
            </div>
          </section>
        </form>
      )}

      <ConfirmDialog
        isOpen={resetDialogOpen}
        onClose={() => setResetDialogOpen(false)}
        onConfirm={handleConfirmReset}
        title="Restore Default Settings"
        message="Reset clinic info, working hours, and notification preferences back to MediQueue defaults?"
        confirmText="Reset to Defaults"
        confirmVariant="danger"
      />
    </DashboardLayout>
  );
}
