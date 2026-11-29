import api from './api';

export async function getPayments(params = {}) {
  const { data } = await api.get('/payments', { params });
  return data;
}

export async function getPaymentById(id) {
  const { data } = await api.get(`/payments/${id}`);
  return data;
}

export async function recordPayment(payload) {
  const { data } = await api.post('/payments/record', payload);
  return data;
}

export async function createPaymentOrder(payload) {
  const { data } = await api.post('/payments/create-order', payload);
  return data;
}

export async function verifyPayment(payload) {
  const { data } = await api.post('/payments/verify', payload);
  return data;
}

export default {
  getPayments,
  getPaymentById,
  recordPayment,
  createPaymentOrder,
  verifyPayment,
};
