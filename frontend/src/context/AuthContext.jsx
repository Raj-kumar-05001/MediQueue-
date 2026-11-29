import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import authService from '../services/authService';
import {
  clearStoredAuth,
  DOCTOR_PROFILE_KEY,
  getStoredToken,
  TOKEN_KEY,
  USER_KEY,
} from '../services/api';

const AuthContext = createContext(null);

export const ROLE_DASHBOARD_MAP = {
  admin: '/admin/dashboard',
  doctor: '/doctor/dashboard',
  receptionist: '/receptionist/dashboard',
  patient: '/patient/dashboard',
};

export function getDashboardPath(role) {
  return ROLE_DASHBOARD_MAP[role] || '/';
}

function readStoredJson(key) {
  const raw = localStorage.getItem(key) || sessionStorage.getItem(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function persistAuth({ token, user, doctorProfile = null }, rememberMe = true) {
  clearStoredAuth();
  const storage = rememberMe ? localStorage : sessionStorage;
  storage.setItem(TOKEN_KEY, token);
  storage.setItem(USER_KEY, JSON.stringify(user));
  if (doctorProfile) {
    storage.setItem(DOCTOR_PROFILE_KEY, JSON.stringify(doctorProfile));
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => readStoredJson(USER_KEY));
  const [doctorProfile, setDoctorProfile] = useState(() => readStoredJson(DOCTOR_PROFILE_KEY));
  const [token, setToken] = useState(() => getStoredToken());
  const [loading, setLoading] = useState(() => Boolean(getStoredToken()));

  const logout = useCallback(() => {
    clearStoredAuth();
    setToken(null);
    setUser(null);
    setDoctorProfile(null);
  }, []);

  useEffect(() => {
    const handleUnauthorized = () => logout();
    window.addEventListener('mediqueue:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('mediqueue:unauthorized', handleUnauthorized);
  }, [logout]);

  useEffect(() => {
    let active = true;

    async function hydrateSession() {
      const existingToken = getStoredToken();
      if (!existingToken) {
        if (active) setLoading(false);
        return;
      }

      try {
        const res = await authService.getProfile();
        if (!active) return;

        const fetchedUser = res?.data?.user || null;
        const fetchedDoctor = res?.data?.doctorProfile || null;

        if (fetchedUser) {
          const isPersistent = Boolean(localStorage.getItem(TOKEN_KEY));
          persistAuth(
            { token: existingToken, user: fetchedUser, doctorProfile: fetchedDoctor },
            isPersistent
          );
          setUser(fetchedUser);
          setDoctorProfile(fetchedDoctor);
          setToken(existingToken);
        }
      } catch {
        if (active) {
          logout();
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    hydrateSession();

    return () => {
      active = false;
    };
  }, [logout]);

  const login = useCallback(async (credentials, rememberMe = true) => {
    const res = await authService.login(credentials);
    const { token: nextToken, user: nextUser, doctorProfile: nextDoctor = null } = res.data;

    persistAuth(
      { token: nextToken, user: nextUser, doctorProfile: nextDoctor },
      rememberMe
    );

    setToken(nextToken);
    setUser(nextUser);
    setDoctorProfile(nextDoctor);

    return {
      ...res,
      user: nextUser,
      doctorProfile: nextDoctor,
      redirectTo: getDashboardPath(nextUser?.role),
    };
  }, []);

  const register = useCallback(async (payload) => {
    const res = await authService.register(payload);
    const { token: nextToken, user: nextUser } = res.data;

    persistAuth({ token: nextToken, user: nextUser, doctorProfile: null }, true);

    setToken(nextToken);
    setUser(nextUser);
    setDoctorProfile(null);

    return {
      ...res,
      user: nextUser,
      redirectTo: getDashboardPath(nextUser?.role || 'patient'),
    };
  }, []);

  const updateUser = useCallback(
    (nextUser) => {
      if (!nextUser) return;
      const isPersistent = Boolean(localStorage.getItem(TOKEN_KEY));
      const activeToken = getStoredToken() || token;
      if (activeToken) {
        persistAuth(
          { token: activeToken, user: nextUser, doctorProfile },
          isPersistent
        );
      }
      setUser(nextUser);
    },
    [doctorProfile, token]
  );

  const refreshProfile = useCallback(async () => {
    const res = await authService.getProfile();
    const fetchedUser = res?.data?.user || null;
    const fetchedDoctor = res?.data?.doctorProfile ?? doctorProfile;
    const activeToken = getStoredToken() || token;
    if (fetchedUser && activeToken) {
      const isPersistent = Boolean(localStorage.getItem(TOKEN_KEY));
      persistAuth(
        { token: activeToken, user: fetchedUser, doctorProfile: fetchedDoctor },
        isPersistent
      );
      setUser(fetchedUser);
      setDoctorProfile(fetchedDoctor);
    }
    return fetchedUser;
  }, [doctorProfile, token]);

  const value = {
    user,
    doctorProfile,
    token,
    loading,
    isAuthenticated: Boolean(token && user),
    login,
    register,
    logout,
    updateUser,
    refreshProfile,
    getDashboardPath,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
