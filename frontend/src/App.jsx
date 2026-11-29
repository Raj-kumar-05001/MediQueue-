import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider } from './context/AuthContext';
import { SocketProvider } from './context/SocketContext';
import { ToastProvider } from './context/ToastContext';

// Layout imports
import PublicLayout from './components/layout/PublicLayout';
import ProtectedRoute from './components/common/ProtectedRoute';

// Loading fallback
const PageLoader = () => (
  <div className="min-h-screen flex items-center justify-center bg-slate-50">
    <div className="flex flex-col items-center gap-3">
      <div className="w-10 h-10 border-4 border-blue-200 border-t-blue-600 rounded-full animate-spin" />
      <p className="text-sm text-slate-500 font-medium">Loading...</p>
    </div>
  </div>
);

/* ---- Public pages ---- */
const HomePage = lazy(() => import('./pages/public/HomePage'));
const DoctorListPage = lazy(() => import('./pages/public/DoctorListPage'));
const DoctorDetailPage = lazy(() => import('./pages/public/DoctorDetailPage'));
const LoginPage = lazy(() => import('./pages/auth/LoginPage'));
const RegisterPage = lazy(() => import('./pages/auth/RegisterPage'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));

/* ---- Admin pages ---- */
const AdminDashboard = lazy(() => import('./pages/admin/AdminDashboard'));
const DoctorManagement = lazy(() => import('./pages/admin/DoctorManagement'));
const AddDoctor = lazy(() => import('./pages/admin/AddDoctor'));
const PatientManagement = lazy(() => import('./pages/admin/PatientManagement'));
const AppointmentManagement = lazy(() => import('./pages/admin/AppointmentManagement'));
const ReceptionistManagement = lazy(() => import('./pages/admin/ReceptionistManagement'));
const AdminReports = lazy(() => import('./pages/admin/AdminReports'));
const AdminSettings = lazy(() => import('./pages/admin/AdminSettings'));

/* ---- Doctor pages ---- */
const DoctorDashboard = lazy(() => import('./pages/Doctor/DoctorDashboard'));
const DoctorAppointments = lazy(() => import('./pages/Doctor/DoctorAppointments'));
const DoctorQueue = lazy(() => import('./pages/Doctor/DoctorQueue'));
const DoctorSchedule = lazy(() => import('./pages/Doctor/DoctorSchedule'));
const DoctorProfile = lazy(() => import('./pages/Doctor/DoctorProfile'));

/* ---- Receptionist pages ---- */
const ReceptionistDashboard = lazy(() => import('./pages/Receptionist/ReceptionistDashboard'));
const ReceptionistAppointments = lazy(() => import('./pages/Receptionist/ReceptionistAppointments'));
const CheckInPage = lazy(() => import('./pages/Receptionist/CheckInPage'));
const ReceptionistQueue = lazy(() => import('./pages/Receptionist/ReceptionistQueue'));
const ReceptionistPatients = lazy(() => import('./pages/Receptionist/ReceptionistPatients'));
const WalkInRegistration = lazy(() => import('./pages/Receptionist/WalkInRegistration'));

/* ---- Patient pages ---- */
const PatientDashboard = lazy(() => import('./pages/Patient/PatientDashboard'));
const PatientAppointments = lazy(() => import('./pages/Patient/PatientAppointments'));
const BookAppointment = lazy(() => import('./pages/Patient/BookAppointment'));
const PatientQueueStatus = lazy(() => import('./pages/Patient/PatientQueueStatus'));
const PatientProfile = lazy(() => import('./pages/Patient/PatientProfile'));
const PatientPayments = lazy(() => import('./pages/Patient/PatientPayments'));

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ToastProvider>
        <SocketProvider>
          <Toaster
            position="top-right"
            toastOptions={{
              duration: 3500,
              style: {
                borderRadius: '12px',
                background: '#1e293b',
                color: '#f1f5f9',
                fontSize: '14px',
                fontWeight: 500,
              },
            }}
          />

          <Suspense fallback={<PageLoader />}>
            <Routes>
              {/* ======= Public Pages ======= */}
              <Route element={<PublicLayout />}>
                <Route path="/" element={<HomePage />} />
                <Route path="/doctors" element={<DoctorListPage />} />
                <Route path="/doctors/:id" element={<DoctorDetailPage />} />
              </Route>

              {/* Auth pages - no layout wrapper */}
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />

              {/* ======= Admin Routes ======= */}
              <Route path="/admin/dashboard" element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AdminDashboard />
                </ProtectedRoute>
              } />
              <Route path="/admin/doctors" element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <DoctorManagement />
                </ProtectedRoute>
              } />
              <Route path="/admin/doctors/add" element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AddDoctor />
                </ProtectedRoute>
              } />
              <Route path="/admin/patients" element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <PatientManagement />
                </ProtectedRoute>
              } />
              <Route path="/admin/appointments" element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AppointmentManagement />
                </ProtectedRoute>
              } />
              <Route path="/admin/receptionists" element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <ReceptionistManagement />
                </ProtectedRoute>
              } />
              <Route path="/admin/reports" element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AdminReports />
                </ProtectedRoute>
              } />
              <Route path="/admin/settings" element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AdminSettings />
                </ProtectedRoute>
              } />

              {/* ======= Doctor Routes ======= */}
              <Route path="/doctor/dashboard" element={
                <ProtectedRoute allowedRoles={['doctor']}>
                  <DoctorDashboard />
                </ProtectedRoute>
              } />
              <Route path="/doctor/appointments" element={
                <ProtectedRoute allowedRoles={['doctor']}>
                  <DoctorAppointments />
                </ProtectedRoute>
              } />
              <Route path="/doctor/queue" element={
                <ProtectedRoute allowedRoles={['doctor']}>
                  <DoctorQueue />
                </ProtectedRoute>
              } />
              <Route path="/doctor/schedule" element={
                <ProtectedRoute allowedRoles={['doctor']}>
                  <DoctorSchedule />
                </ProtectedRoute>
              } />
              <Route path="/doctor/profile" element={
                <ProtectedRoute allowedRoles={['doctor']}>
                  <DoctorProfile />
                </ProtectedRoute>
              } />

              {/* ======= Receptionist Routes ======= */}
              <Route path="/receptionist/dashboard" element={
                <ProtectedRoute allowedRoles={['receptionist']}>
                  <ReceptionistDashboard />
                </ProtectedRoute>
              } />
              <Route path="/receptionist/appointments" element={
                <ProtectedRoute allowedRoles={['receptionist']}>
                  <ReceptionistAppointments />
                </ProtectedRoute>
              } />
              <Route path="/receptionist/check-in" element={
                <ProtectedRoute allowedRoles={['receptionist']}>
                  <CheckInPage />
                </ProtectedRoute>
              } />
              <Route path="/receptionist/queue" element={
                <ProtectedRoute allowedRoles={['receptionist']}>
                  <ReceptionistQueue />
                </ProtectedRoute>
              } />
              <Route path="/receptionist/patients" element={
                <ProtectedRoute allowedRoles={['receptionist']}>
                  <ReceptionistPatients />
                </ProtectedRoute>
              } />
              <Route path="/receptionist/walk-in" element={
                <ProtectedRoute allowedRoles={['receptionist']}>
                  <WalkInRegistration />
                </ProtectedRoute>
              } />

              {/* ======= Patient Routes ======= */}
              <Route path="/patient/dashboard" element={
                <ProtectedRoute allowedRoles={['patient']}>
                  <PatientDashboard />
                </ProtectedRoute>
              } />
              <Route path="/patient/appointments" element={
                <ProtectedRoute allowedRoles={['patient']}>
                  <PatientAppointments />
                </ProtectedRoute>
              } />
              <Route path="/patient/book/:doctorId" element={
                <ProtectedRoute allowedRoles={['patient']}>
                  <BookAppointment />
                </ProtectedRoute>
              } />
              <Route path="/patient/queue-status" element={
                <ProtectedRoute allowedRoles={['patient']}>
                  <PatientQueueStatus />
                </ProtectedRoute>
              } />
              <Route path="/patient/profile" element={
                <ProtectedRoute allowedRoles={['patient']}>
                  <PatientProfile />
                </ProtectedRoute>
              } />
              <Route path="/patient/payments" element={
                <ProtectedRoute allowedRoles={['patient']}>
                  <PatientPayments />
                </ProtectedRoute>
              } />

              {/* Catch-all */}
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </Suspense>
        </SocketProvider>
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
