import React from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import PageLoader from '../components/common/PageLoader';
import { useAuth } from '../hooks/useAuth';
import { getDashboardPath } from '../utils/navigation';

export default function PublicRoute({ children }) {
  const { user, isAuthenticated, loading } = useAuth();

  if (loading) {
    return <PageLoader />;
  }

  if (isAuthenticated) {
    return <Navigate to={getDashboardPath(user?.role)} replace />;
  }

  return children || <Outlet />;
}
