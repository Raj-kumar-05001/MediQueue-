import api from './api';

export async function login(credentials) {
  const { data } = await api.post('/auth/login', credentials);
  return data;
}

export async function register(userData) {
  const { data } = await api.post('/auth/register', userData);
  return data;
}

export async function getProfile() {
  const { data } = await api.get('/auth/profile');
  return data;
}

export async function updateProfile(profileData) {
  const { data } = await api.put('/auth/profile', profileData);
  return data;
}

export async function changePassword(passwords) {
  const { data } = await api.put('/auth/change-password', passwords);
  return data;
}

export async function createStaffAccount(payload) {
  const { data } = await api.post('/auth/create-staff', payload);
  return data;
}

const authService = {
  login,
  register,
  getProfile,
  updateProfile,
  changePassword,
  createStaffAccount,
};

export default authService;
