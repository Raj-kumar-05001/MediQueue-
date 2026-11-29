// scheduleService.js
// Named + default exports for schedule-related API calls

import api from './api';

export async function getSchedule(doctorId) {
  const { data } = await api.get(`/schedules/${doctorId}`);
  return data;
}

export async function setSchedule(doctorId, scheduleData) {
  const { data } = await api.post(`/schedules/${doctorId}`, scheduleData);
  return data;
}

export async function getExceptions(doctorId, params = {}) {
  const { data } = await api.get(`/schedules/${doctorId}/exceptions`, { params });
  return data;
}

export async function addException(doctorId, exceptionData) {
  const { data } = await api.post(`/schedules/${doctorId}/exceptions`, exceptionData);
  return data;
}

export async function deleteException(doctorId, exceptionId) {
  const { data } = await api.delete(`/schedules/${doctorId}/exceptions/${exceptionId}`);
  return data;
}

export async function getAvailableSlots(doctorId, date) {
  const { data } = await api.get(`/schedules/${doctorId}/slots`, { params: { date } });
  return data;
}

const scheduleService = {
  getSchedule,
  setSchedule,
  getExceptions,
  addException,
  deleteException,
  getAvailableSlots,
};

export default scheduleService;
