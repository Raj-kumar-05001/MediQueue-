import { Link } from 'react-router-dom';
import { Activity, ArrowLeft, Home, Stethoscope } from 'lucide-react';

export default function NotFoundPage() {
  return (
    <div className="relative min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 via-white to-cyan-50 px-4 py-16 overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 right-0 h-80 w-80 rounded-full bg-blue-200/35 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 left-0 h-80 w-80 rounded-full bg-cyan-200/35 blur-3xl"
      />

      <div className="relative max-w-lg w-full rounded-3xl bg-white/95 backdrop-blur-md border border-blue-100 p-8 sm:p-12 text-center shadow-medical-lg animate-fade-in-up">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-cyan-500 text-white shadow-medical-md">
          <Activity className="h-8 w-8" />
        </div>

        <p className="mt-6 text-6xl sm:text-7xl font-extrabold tracking-tight bg-gradient-to-r from-blue-600 to-cyan-600 bg-clip-text text-transparent">
          404
        </p>

        <h1 className="mt-3 text-2xl sm:text-3xl font-extrabold text-slate-900">
          Page Not Found
        </h1>
        <p className="mt-3 text-sm sm:text-base text-slate-600 leading-relaxed">
          The page or clinic resource you are looking for does not exist or may have been moved.
        </p>

        <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3.5">
          <Link
            to="/"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-blue-600 to-blue-700 px-6 py-3.5 text-sm font-bold text-white shadow-medical-md hover:from-blue-700 hover:to-blue-800 transition-all"
          >
            <Home className="h-4 w-4" />
            <span>Go Home</span>
          </Link>

          <Link
            to="/doctors"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-6 py-3.5 text-sm font-bold text-slate-700 hover:border-blue-200 hover:bg-blue-50/50 hover:text-blue-700 transition-colors"
          >
            <Stethoscope className="h-4 w-4" />
            <span>Browse Doctors</span>
          </Link>
        </div>

        <button
          type="button"
          onClick={() => window.history.back()}
          className="mt-6 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-blue-600 transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Return to previous page
        </button>
      </div>
    </div>
  );
}
