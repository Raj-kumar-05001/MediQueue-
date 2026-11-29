// queueService.js — All queue-related API calls

import api from './api';

export async function checkIn(appointmentId) {
  const { data } = await api.post(`/queue/check-in/${appointmentId}`);
  return data;
}

export const checkInPatient = checkIn;

export async function getQueueStatus(params = {}) {
  const { data } = await api.get('/queue/my-status', { params });
  return data;
}

// alias used by useQueue hook
export const getMyQueueStatus = getQueueStatus;

export async function getDoctorQueue(doctorId, params = {}) {
  const { data } = await api.get(`/queue/doctor/${doctorId}`, { params });
  return data;
}

export async function callNext(doctorId) {
  const { data } = await api.post(`/queue/doctor/${doctorId}/next`);
  return data;
}

// alias used by some pages
export const callNextPatient = callNext;

export async function startConsultation(entryId) {
  const { data } = await api.patch(`/queue/entries/${entryId}/start`);
  return data;
}

export async function completeConsultation(entryId, payload = {}) {
  const { data } = await api.patch(`/queue/entries/${entryId}/complete`, payload);
  return data;
}

export async function skipPatient(entryId) {
  const { data } = await api.patch(`/queue/entries/${entryId}/skip`);
  return data;
}

export async function closeQueue(doctorId) {
  const { data } = await api.patch(`/queue/doctor/${doctorId}/close`);
  return data;
}

export const closeDoctorQueue = closeQueue;

const queueService = {
  checkIn,
  checkInPatient,
  getQueueStatus,
  getMyQueueStatus,
  getDoctorQueue,
  callNext,
  callNextPatient,
  startConsultation,
  completeConsultation,
  skipPatient,
  closeQueue,
  closeDoctorQueue,
};

export default queueService;
