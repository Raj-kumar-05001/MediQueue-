import api from './api';

export async function bookAppointment(payload) {
  const { data } = await api.post('/appointments', payload);
  return data;
}

export async function getMyAppointments(params = {}) {
  const { data } = await api.get('/appointments/my', { params });
  return data;
}

export async function getAppointments(params = {}) {
  const { data } = await api.get('/appointments', { params });
  return data;
}

export async function getDoctorAppointments(params = {}) {
  const { data } = await api.get('/appointments/doctor', { params });
  return data;
}

export async function getTodayAppointments(params = {}) {
  const { data } = await api.get('/appointments/today', { params });
  return data;
}

export async function getAppointmentById(id) {
  const { data } = await api.get(`/appointments/${id}`);
  return data;
}

export async function cancelAppointment(id, cancellationReason) {
  const { data } = await api.patch(`/appointments/${id}/cancel`, {
    cancellationReason,
  });
  return data;
}

export async function rescheduleAppointment(id, payload) {
  const { data } = await api.patch(`/appointments/${id}/reschedule`, payload);
  return data;
}

export async function markNoShow(id) {
  const { data } = await api.patch(`/appointments/${id}/no-show`);
  return data;
}

const appointmentService = {
  bookAppointment,
  getMyAppointments,
  getAppointments,
  getDoctorAppointments,
  getTodayAppointments,
  getAppointmentById,
  cancelAppointment,
  rescheduleAppointment,
  markNoShow,
};

export default appointmentService;
