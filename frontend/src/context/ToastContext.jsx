// ToastContext.jsx
// Wraps react-hot-toast and exposes a useToast hook with convenient helpers

import React, { createContext, useContext, useCallback } from 'react';
import toast from 'react-hot-toast';

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const success = useCallback((message, options = {}) => {
    toast.success(message, options);
  }, []);

  const error = useCallback((message, options = {}) => {
    toast.error(message, options);
  }, []);

  const info = useCallback((message, options = {}) => {
    toast(message, { icon: 'ℹ️', ...options });
  }, []);

  const warn = useCallback((message, options = {}) => {
    toast(message, { icon: '⚠️', ...options });
  }, []);

  const loading = useCallback((message, options = {}) => {
    return toast.loading(message, options);
  }, []);

  const dismiss = useCallback((id) => {
    toast.dismiss(id);
  }, []);

  const value = { success, error, info, warn, loading, dismiss, toast };

  return <ToastContext.Provider value={value}>{children}</ToastContext.Provider>;
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    // Fallback to raw toast if used outside provider
    return {
      success: toast.success,
      error: toast.error,
      info: (msg) => toast(msg, { icon: 'ℹ️' }),
      warn: (msg) => toast(msg, { icon: '⚠️' }),
      loading: toast.loading,
      dismiss: toast.dismiss,
      toast,
    };
  }
  return ctx;
}

export default ToastContext;
