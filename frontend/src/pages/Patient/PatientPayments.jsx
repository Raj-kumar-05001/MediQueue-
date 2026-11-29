import React, { useState, useEffect, useCallback } from 'react';
import {
  CreditCard,
  CheckCircle2,
  Clock,
  RefreshCw,
  Search,
  Receipt,
  Download,
  AlertCircle,
  Loader2,
} from 'lucide-react';

import DashboardLayout from '../../components/DashboardLayout';
import { PATIENT_MENU_ITEMS } from './PatientDashboard';
import PaymentModal from '../../components/common/PaymentModal';
import paymentService from '../../services/paymentService';
import appointmentService from '../../services/appointmentService';
import { formatDate, formatCurrency, getDoctorName } from '../../utils/formatters';

export default function PatientPayments() {
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedAppointmentForPayment, setSelectedAppointmentForPayment] = useState(null);
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);

  const fetchPaymentData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await appointmentService.getMyAppointments({ limit: 50 });
      const list = Array.isArray(res?.data) ? res.data : [];
      setAppointments(list);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPaymentData();
  }, [fetchPaymentData]);

  const totalPaid = appointments
    .filter((a) => a.paymentStatus === 'completed')
    .reduce((sum, a) => sum + (a.doctorId?.consultationFee || 0), 0);

  return (
    <DashboardLayout
      title="Payment History"
      subtitle="View your consultation invoices and payment records."
      menuItems={PATIENT_MENU_ITEMS}
      actions={
        <button
          type="button"
          onClick={fetchPaymentData}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 transition-colors"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      }
    >
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Stats Row */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-2xl bg-white border border-slate-200/80 p-5 shadow-sm">
            <span className="text-xs font-semibold text-slate-500">Total Consultations</span>
            <p className="mt-2 text-2xl font-extrabold text-slate-900">{appointments.length}</p>
          </div>
          <div className="rounded-2xl bg-white border border-slate-200/80 p-5 shadow-sm">
            <span className="text-xs font-semibold text-slate-500">Completed Payments</span>
            <p className="mt-2 text-2xl font-extrabold text-emerald-600">
              {appointments.filter((a) => a.paymentStatus === 'completed').length}
            </p>
          </div>
          <div className="rounded-2xl bg-white border border-slate-200/80 p-5 shadow-sm">
            <span className="text-xs font-semibold text-slate-500">Total Billed</span>
            <p className="mt-2 text-2xl font-extrabold text-slate-900">
              {formatCurrency(totalPaid)}
            </p>
          </div>
        </div>

        {/* Payments Table */}
        <div className="rounded-3xl bg-white border border-slate-200/80 p-6 shadow-sm space-y-4">
          <h3 className="text-base font-bold text-slate-900">Consultation Payment Records</h3>

          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center text-slate-400">
              <Loader2 className="h-6 w-6 animate-spin text-teal-600" />
              <p className="mt-2 text-xs font-medium">Loading payment history...</p>
            </div>
          ) : appointments.length === 0 ? (
            <div className="py-10 text-center">
              <Receipt className="mx-auto h-10 w-10 text-slate-300" />
              <p className="mt-2 text-sm font-semibold text-slate-700">No payment records found</p>
              <p className="text-xs text-slate-400 mt-0.5">
                Invoices generated from clinic consultations will be listed here.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {appointments.map((appt) => (
                <div
                  key={appt._id}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <p className="font-bold text-slate-900 text-sm">
                      {getDoctorName(appt.doctorId)}
                    </p>
                    <p className="text-slate-500">
                      {appt.doctorId?.specialization} • Ref: {appt.referenceNumber || '—'}
                    </p>
                    <p className="text-slate-400 mt-0.5 font-medium">
                      Date: {formatDate(appt.appointmentDate)}
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <p className="font-extrabold text-slate-900 text-sm">
                        {formatCurrency(appt.doctorId?.consultationFee || 0)}
                      </p>
                      <span className="text-[11px] font-semibold text-slate-500 capitalize">
                        {appt.paymentStatus === 'completed'
                          ? 'Online / Paid'
                          : 'Pending Payment'}
                      </span>
                    </div>

                    {appt.paymentStatus === 'completed' ? (
                      <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-bold text-[11px] bg-emerald-50 text-emerald-700 border border-emerald-200">
                        <CheckCircle2 className="h-3 w-3" /> Paid
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedAppointmentForPayment(appt);
                          setPaymentModalOpen(true);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3 py-1.5 font-bold text-xs text-white shadow-xs hover:bg-teal-700 transition"
                      >
                        <CreditCard className="h-3.5 w-3.5" />
                        Pay Now
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Pay Online Modal */}
      <PaymentModal
        isOpen={paymentModalOpen}
        onClose={() => {
          setPaymentModalOpen(false);
          setSelectedAppointmentForPayment(null);
        }}
        appointment={selectedAppointmentForPayment}
        userRole="patient"
        onPaymentSuccess={() => {
          fetchPaymentData();
        }}
      />
    </DashboardLayout>
  );
}
