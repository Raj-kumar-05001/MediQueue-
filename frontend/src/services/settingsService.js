import api from './api';

const SETTINGS_STORAGE_KEY = 'mediqueue_clinic_settings';

export const DEFAULT_CLINIC_SETTINGS = {
  clinicInfo: {
    name: 'MediQueue Smart Clinic',
    address: '24 Healthcare Avenue, Medical District',
    phone: '+91 98765 43210',
    email: 'admin@mediqueue.clinic',
    tagline: 'Smart Appointment & Live Queue Management',
    defaultAppointmentDuration: 15,
  },
  workingHours: [
    { day: 'Monday', isOpen: true, openTime: '09:00', closeTime: '18:00', breakStart: '13:00', breakEnd: '14:00' },
    { day: 'Tuesday', isOpen: true, openTime: '09:00', closeTime: '18:00', breakStart: '13:00', breakEnd: '14:00' },
    { day: 'Wednesday', isOpen: true, openTime: '09:00', closeTime: '18:00', breakStart: '13:00', breakEnd: '14:00' },
    { day: 'Thursday', isOpen: true, openTime: '09:00', closeTime: '18:00', breakStart: '13:00', breakEnd: '14:00' },
    { day: 'Friday', isOpen: true, openTime: '09:00', closeTime: '18:00', breakStart: '13:00', breakEnd: '14:00' },
    { day: 'Saturday', isOpen: true, openTime: '09:00', closeTime: '14:00', breakStart: '', breakEnd: '' },
    { day: 'Sunday', isOpen: false, openTime: '09:00', closeTime: '13:00', breakStart: '', breakEnd: '' },
  ],
  notifications: {
    emailBookingConfirmations: true,
    emailAppointmentReminders: true,
    smsQueueAlerts: true,
    inAppQueueAlerts: true,
    cancellationAlerts: true,
    dailySummaryReport: false,
    reminderLeadHours: 2,
  },
};

function readLocalSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_CLINIC_SETTINGS;
    const parsed = JSON.parse(raw);
    return {
      clinicInfo: { ...DEFAULT_CLINIC_SETTINGS.clinicInfo, ...(parsed.clinicInfo || {}) },
      workingHours: Array.isArray(parsed.workingHours)
        ? parsed.workingHours
        : DEFAULT_CLINIC_SETTINGS.workingHours,
      notifications: { ...DEFAULT_CLINIC_SETTINGS.notifications, ...(parsed.notifications || {}) },
    };
  } catch {
    return DEFAULT_CLINIC_SETTINGS;
  }
}

export async function getClinicSettings() {
  try {
    const { data: res } = await api.get('/settings');
    const serverSettings = res?.data;
    if (serverSettings) {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(serverSettings));
      return { data: serverSettings, source: 'server' };
    }
  } catch (err) {
    const status = err?.response?.status ?? err?.status;
    if (status !== 404 && status !== 405 && status !== 501) {
      throw err;
    }
  }
  return { data: readLocalSettings(), source: 'local' };
}

export async function saveClinicSettings(settings) {
  localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  try {
    const { data: res } = await api.put('/settings', settings);
    return { data: res?.data || settings, source: 'server' };
  } catch (err) {
    const status = err?.response?.status ?? err?.status;
    if (status !== 404 && status !== 405 && status !== 501) {
      throw err;
    }
    return { data: settings, source: 'local' };
  }
}

export default {
  DEFAULT_CLINIC_SETTINGS,
  getClinicSettings,
  saveClinicSettings,
};
