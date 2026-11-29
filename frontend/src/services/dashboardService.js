import api from './api';

export async function getAdminDashboard() {
  const { data } = await api.get('/dashboard/admin');
  return data;
}

export async function getDoctorDashboard() {
  const { data } = await api.get('/dashboard/doctor');
  return data;
}

export const getDoctorStats = getDoctorDashboard;

export async function getReceptionistDashboard() {
  const { data } = await api.get('/dashboard/receptionist');
  return data;
}

export const getReceptionistStats = getReceptionistDashboard;

export async function getAppointmentReport(params = {}) {
  const { data } = await api.get('/dashboard/reports/appointments', { params });
  return data;
}

export async function getRevenueReport(params = {}) {
  const { data } = await api.get('/dashboard/reports/revenue', { params });
  return data;
}

export default {
  getAdminDashboard,
  getDoctorDashboard,
  getDoctorStats,
  getReceptionistDashboard,
  getReceptionistStats,
  getAppointmentReport,
  getRevenueReport,
};
