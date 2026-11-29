import api from './api';

function cleanQueryParams(params = {}) {
  const query = { page: params.page ?? 1, limit: params.limit ?? 10 };
  Object.entries(params).forEach(([key, value]) => {
    if (key === 'page' || key === 'limit') return;
    if (value !== undefined && value !== null && String(value).trim() !== '') {
      query[key] = typeof value === 'string' ? value.trim() : value;
    }
  });
  return query;
}

export async function getDoctors(params = {}) {
  const { data } = await api.get('/doctors', { params: cleanQueryParams(params) });
  return data;
}

export async function getDoctorById(id) {
  const { data } = await api.get(`/doctors/${id}`);
  return data;
}

export async function getDoctorProfile() {
  const { data } = await api.get('/doctors/profile');
  return data;
}

export async function updateDoctorProfile(payload) {
  const { data } = await api.put('/doctors/profile', payload);
  return data;
}

export async function addDoctor(payload) {
  const { data } = await api.post('/doctors', payload);
  return data;
}

export async function updateDoctor(id, payload) {
  const { data } = await api.put(`/doctors/${id}`, payload);
  return data;
}

export async function toggleDoctorStatus(id, isActive) {
  try {
    const { data } = await api.patch(`/doctors/${id}/status`, { isActive });
    return data;
  } catch (err) {
    const status = err?.response?.status ?? err?.status;
    if (status === 404 || status === 405) {
      const { data } = await api.put(`/doctors/${id}`, { isActive });
      return data;
    }
    throw err;
  }
}

const doctorService = {
  getDoctors,
  getDoctorById,
  getDoctorProfile,
  updateDoctorProfile,
  addDoctor,
  updateDoctor,
  toggleDoctorStatus,
};

export default doctorService;
