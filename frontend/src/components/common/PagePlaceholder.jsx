import React from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { useSocket } from '../../hooks/useSocket';
import { getDashboardPath } from '../../utils/navigation';

export default function PagePlaceholder({ title, description, section = 'MediQueue' }) {
  const { user, isAuthenticated, logout } = useAuth();
  const { isConnected } = useSocket();

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2 font-bold text-primary-900 text-lg">
            <span className="h-8 w-8 rounded-lg bg-primary-600 text-white flex items-center justify-center text-sm">
              MQ
            </span>
            MediQueue
          </Link>

          <nav className="flex items-center gap-4 text-sm font-medium">
            <Link to="/doctors" className="text-slate-600 hover:text-primary-600 transition-colors">
              Doctors
            </Link>
            {isAuthenticated ? (
              <>
                <Link
                  to={getDashboardPath(user?.role)}
                  className="text-primary-600 hover:text-primary-700"
                >
                  Dashboard
                </Link>
                <span
                  className={`inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full ${
                    isConnected
                      ? 'bg-secondary-50 text-secondary-700'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  <span
                    className={`h-2 w-2 rounded-full ${
                      isConnected ? 'bg-secondary-500' : 'bg-slate-400'
                    }`}
                  />
                  {isConnected ? 'Live' : 'Offline'}
                </span>
                <button
                  type="button"
                  onClick={logout}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100"
                >
                  Logout
                </button>
              </>
            ) : (
              <>
                <Link to="/login" className="text-slate-600 hover:text-primary-600">
                  Login
                </Link>
                <Link
                  to="/register"
                  className="px-3 py-1.5 rounded-lg bg-primary-600 text-white hover:bg-primary-700"
                >
                  Register
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-12">
        <div className="bg-white border border-slate-200 rounded-2xl p-8 shadow-sm">
          <span className="inline-block text-xs font-semibold uppercase tracking-wider text-primary-700 bg-primary-50 px-3 py-1 rounded-full">
            {section}
          </span>
          <h1 className="mt-4 text-2xl font-bold text-slate-900">{title}</h1>
          {description && <p className="mt-2 text-slate-600">{description}</p>}
        </div>
      </main>
    </div>
  );
}
