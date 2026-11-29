import api from './api';

export async function getPatients(params = {}) {
  const { data } = await api.get('/patients', { params });
  return data;
}

export async function getPatientById(id) {
  const { data } = await api.get(`/patients/${id}`);
  return data;
}

export async function getPatientHistory(id, params = {}) {
  const { data } = await api.get(`/patients/${id}/history`, { params });
  return data;
}

export default {
  getPatients,
  getPatientById,
  getPatientHistory,
};
