import axios from 'axios';

export const TOKEN_KEY = 'mediqueue_token';
export const USER_KEY = 'mediqueue_user';
export const DOCTOR_PROFILE_KEY = 'mediqueue_doctor_profile';

export function getStoredToken() {
  return localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY) || null;
}

export function clearStoredAuth() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  localStorage.removeItem(DOCTOR_PROFILE_KEY);
  sessionStorage.removeItem(TOKEN_KEY);
  sessionStorage.removeItem(USER_KEY);
  sessionStorage.removeItem(DOCTOR_PROFILE_KEY);
}

export function getApiErrorMessage(error, fallback = 'Something went wrong. Please try again.') {
  if (!error) return fallback;
  const data = error.response?.data;
  if (data) {
    if (Array.isArray(data.errors) && data.errors.length > 0 && data.errors[0]?.message) {
      return data.errors[0].message;
    }
    if (typeof data.message === 'string' && data.message.trim()) {
      return data.message;
    }
  }
  if (typeof error.message === 'string' && error.message.trim()) {
    if (error.message === 'Network Error') {
      return 'Unable to connect to MediQueue server. Please check your connection.';
    }
    return error.message;
  }
  return fallback;
}

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use(
  (config) => {
    const token = getStoredToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const requestUrl = error.config?.url || '';
    const isAuthEndpoint =
      requestUrl.includes('/auth/login') || requestUrl.includes('/auth/register');

    if (status === 401 && !isAuthEndpoint) {
      clearStoredAuth();
      window.dispatchEvent(new CustomEvent('mediqueue:unauthorized'));
    }

    return Promise.reject(error);
  }
);

export default api;
