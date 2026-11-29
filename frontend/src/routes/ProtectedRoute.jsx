import React from 'react';
import { Link, Navigate, Outlet, useLocation } from 'react-router-dom';
import PageLoader from '../components/common/PageLoader';
import { useAuth } from '../hooks/useAuth';
import { getDashboardPath } from '../utils/navigation';

export default function ProtectedRoute({ allowedRoles = [], children }) {
  const { user, isAuthenticated, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return <PageLoader label="Verifying your session..." />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (allowedRoles.length > 0 && !allowedRoles.includes(user?.role)) {
    const fallbackDashboard = getDashboardPath(user?.role);

    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl shadow-sm p-8 text-center">
          <div className="mx-auto mb-4 h-12 w-12 rounded-full bg-accent-100 text-accent-700 flex items-center justify-center font-bold text-lg">
            403
          </div>
          <h1 className="text-xl font-semibold text-slate-900">Access Restricted</h1>
          <p className="mt-2 text-sm text-slate-600">
            Your account role (<span className="font-medium capitalize">{user?.role}</span>) does
            not have permission to view this page.
          </p>
          <div className="mt-6 flex items-center justify-center gap-3">
            <Link
              to={fallbackDashboard}
              className="px-4 py-2 rounded-lg bg-primary-600 text-white text-sm font-medium hover:bg-primary-700 transition-colors"
            >
              Go to My Dashboard
            </Link>
            <Link
              to="/"
              className="px-4 py-2 rounded-lg border border-slate-200 text-slate-700 text-sm font-medium hover:bg-slate-100 transition-colors"
            >
              Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return children || <Outlet />;
}
