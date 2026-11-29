import api from './api';
import { createStaffAccount } from './authService';

const RECEPTIONISTS_CACHE_KEY = 'mediqueue_admin_receptionists';

function readCachedReceptionists() {
  try {
    const raw = localStorage.getItem(RECEPTIONISTS_CACHE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeCachedReceptionists(list) {
  try {
    localStorage.setItem(RECEPTIONISTS_CACHE_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage quota errors
  }
}

function upsertCachedReceptionist(user) {
  if (!user) return;
  const existing = readCachedReceptionists();
  const id = user._id || user.email;
  const idx = existing.findIndex((item) => (item._id || item.email) === id);
  const next =
    idx >= 0
      ? existing.map((item, i) => (i === idx ? { ...item, ...user } : item))
      : [user, ...existing];
  writeCachedReceptionists(next);
}

/**
 * Fetch receptionists list from `/api/users?role=receptionist` when mounted,
 * gracefully falling back to locally tracked staff created via `/api/auth/create-staff`.
 */
export async function getReceptionists(params = {}) {
  try {
    const { data: res } = await api.get('/users', {
      params: { role: 'receptionist', ...params },
    });
    const list = Array.isArray(res?.data) ? res.data : [];
    writeCachedReceptionists(list);
    return {
      data: list,
      pagination: res?.pagination || null,
      source: 'server',
    };
  } catch (err) {
    const status = err?.response?.status ?? err?.status;
    if (status !== 404 && status !== 405 && status !== 501) {
      throw err;
    }

    const cached = readCachedReceptionists();
    const search = String(params.search || '').trim().toLowerCase();
    const filtered = search
      ? cached.filter(
          (item) =>
            item.name?.toLowerCase().includes(search) ||
            item.email?.toLowerCase().includes(search) ||
            item.phone?.toLowerCase().includes(search)
        )
      : cached;

    return {
      data: filtered,
      pagination: null,
      source: 'local',
    };
  }
}

export async function createReceptionist(payload) {
  const res = await createStaffAccount({
    ...payload,
    role: 'receptionist',
  });
  const created = res?.data?.user || res?.data;
  if (created) {
    upsertCachedReceptionist(created);
  }
  return res;
}

export async function toggleReceptionistStatus(user, nextStatus) {
  const id = user._id;
  try {
    const { data: res } = await api.patch(`/users/${id}/status`, { isActive: nextStatus });
    const updated = res?.data?.user || res?.data || { ...user, isActive: nextStatus };
    upsertCachedReceptionist(updated);
    return { data: updated, source: 'server' };
  } catch (err) {
    const status = err?.response?.status ?? err?.status;
    if (status !== 404 && status !== 405 && status !== 501) {
      throw err;
    }
    const updated = { ...user, isActive: nextStatus };
    upsertCachedReceptionist(updated);
    return { data: updated, source: 'local' };
  }
}

export default {
  getReceptionists,
  createReceptionist,
  toggleReceptionistStatus,
};
