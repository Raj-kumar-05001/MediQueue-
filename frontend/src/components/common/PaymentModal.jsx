import React, { useState } from 'react';
import {
  CreditCard,
  QrCode,
  Banknote,
  CheckCircle2,
  X,
  Loader2,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { recordPayment } from '../../services/paymentService';
import { formatCurrency, getDoctorName } from '../../utils/formatters';

export default function PaymentModal({
  isOpen,
  onClose,
  appointment,
  userRole = 'patient',
  onPaymentSuccess,
}) {
  const isStaff = ['admin', 'receptionist', 'doctor'].includes(userRole);
  const [paymentMethod, setPaymentMethod] = useState(isStaff ? 'cash' : 'online');
  const [submitting, setSubmitting] = useState(false);
  const [notes, setNotes] = useState('');

  if (!isOpen || !appointment) return null;

  const feeAmount = appointment.doctorId?.consultationFee || 500;
  const doctorName = getDoctorName(appointment.doctorId);
  const patientName = appointment.patientId?.name || 'Patient';

  const handlePay = async () => {
    setSubmitting(true);
    try {
      const res = await recordPayment({
        appointmentId: appointment._id,
        paymentMethod: paymentMethod,
        amount: feeAmount,
        notes: notes.trim() || undefined,
      });

      toast.success(res?.message || 'Payment completed successfully!');
      if (typeof onPaymentSuccess === 'function') {
        onPaymentSuccess(res?.data || appointment);
      }
      onClose();
    } catch (err) {
      toast.error(err?.response?.data?.message || err.message || 'Payment failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl space-y-5 border border-slate-100">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-600">
              <CreditCard className="h-5 w-5" />
            </span>
            <div>
              <h3 className="text-base font-extrabold text-slate-900">
                {isStaff ? 'Collect Consultation Fee' : 'Pay Consultation Fee'}
              </h3>
              <p className="text-xs text-slate-500">
                Ref: {appointment.referenceNumber || 'MQ-APPT'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 transition"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Bill Summary */}
        <div className="rounded-2xl bg-slate-50 p-4 border border-slate-100/80 space-y-2">
          <div className="flex justify-between items-center text-xs">
            <span className="text-slate-500">Doctor / Specialist:</span>
            <span className="font-bold text-slate-800">{doctorName}</span>
          </div>
          <div className="flex justify-between items-center text-xs">
            <span className="text-slate-500">Patient:</span>
            <span className="font-semibold text-slate-800">{patientName}</span>
          </div>
          <div className="pt-2 border-t border-slate-200/60 flex justify-between items-baseline">
            <span className="text-xs font-bold text-slate-700">Total Payable:</span>
            <span className="text-2xl font-black text-teal-600">
              {formatCurrency(feeAmount)}
            </span>
          </div>
        </div>

        {/* Payment Method Selection */}
        <div className="space-y-2.5">
          <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
            Select Payment Method:
          </label>

          <div className="grid grid-cols-3 gap-2">
            {isStaff ? (
              <>
                <button
                  type="button"
                  onClick={() => setPaymentMethod('cash')}
                  className={`flex flex-col items-center gap-1.5 p-3 rounded-2xl border text-xs font-bold transition ${
                    paymentMethod === 'cash'
                      ? 'border-teal-600 bg-teal-50/70 text-teal-800 ring-2 ring-teal-600/20'
                      : 'border-slate-200 hover:bg-slate-50 text-slate-600'
                  }`}
                >
                  <Banknote className="h-5 w-5 text-emerald-600" />
                  Cash
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentMethod('upi')}
                  className={`flex flex-col items-center gap-1.5 p-3 rounded-2xl border text-xs font-bold transition ${
                    paymentMethod === 'upi'
                      ? 'border-teal-600 bg-teal-50/70 text-teal-800 ring-2 ring-teal-600/20'
                      : 'border-slate-200 hover:bg-slate-50 text-slate-600'
                  }`}
                >
                  <QrCode className="h-5 w-5 text-indigo-600" />
                  UPI / QR
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentMethod('card')}
                  className={`flex flex-col items-center gap-1.5 p-3 rounded-2xl border text-xs font-bold transition ${
                    paymentMethod === 'card'
                      ? 'border-teal-600 bg-teal-50/70 text-teal-800 ring-2 ring-teal-600/20'
                      : 'border-slate-200 hover:bg-slate-50 text-slate-600'
                  }`}
                >
                  <CreditCard className="h-5 w-5 text-blue-600" />
                  Card Swipe
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setPaymentMethod('online')}
                  className={`flex flex-col items-center gap-1.5 p-3 rounded-2xl border text-xs font-bold transition ${
                    paymentMethod === 'online'
                      ? 'border-teal-600 bg-teal-50/70 text-teal-800 ring-2 ring-teal-600/20'
                      : 'border-slate-200 hover:bg-slate-50 text-slate-600'
                  }`}
                >
                  <Sparkles className="h-5 w-5 text-amber-500" />
                  Instant Pay
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentMethod('upi')}
                  className={`flex flex-col items-center gap-1.5 p-3 rounded-2xl border text-xs font-bold transition ${
                    paymentMethod === 'upi'
                      ? 'border-teal-600 bg-teal-50/70 text-teal-800 ring-2 ring-teal-600/20'
                      : 'border-slate-200 hover:bg-slate-50 text-slate-600'
                  }`}
                >
                  <QrCode className="h-5 w-5 text-indigo-600" />
                  UPI / QR
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentMethod('card')}
                  className={`flex flex-col items-center gap-1.5 p-3 rounded-2xl border text-xs font-bold transition ${
                    paymentMethod === 'card'
                      ? 'border-teal-600 bg-teal-50/70 text-teal-800 ring-2 ring-teal-600/20'
                      : 'border-slate-200 hover:bg-slate-50 text-slate-600'
                  }`}
                >
                  <CreditCard className="h-5 w-5 text-blue-600" />
                  Card
                </button>
              </>
            )}
          </div>
        </div>

        {/* Dynamic Detail for Selected Mode */}
        {paymentMethod === 'upi' && (
          <div className="rounded-2xl border border-dashed border-indigo-200 bg-indigo-50/50 p-4 text-center space-y-2">
            <p className="text-xs font-bold text-indigo-900">Scan Clinic QR Code or use UPI ID</p>
            <div className="mx-auto flex h-24 w-24 items-center justify-center rounded-xl bg-white border border-indigo-100 shadow-xs">
              <QrCode className="h-16 w-16 text-indigo-600" />
            </div>
            <p className="text-[11px] font-mono text-indigo-700 font-semibold">
              UPI: mediqueue.clinic@icici
            </p>
          </div>
        )}

        {isStaff && (
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Receipt / Transaction Note (Optional):
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Paid in cash at counter, UPI Ref #..."
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-teal-500 focus:outline-none"
            />
          </div>
        )}

        {/* Security badge */}
        <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
          <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
          <span>Secure clinic transaction recorded in MongoDB Atlas.</span>
        </div>

        {/* Actions */}
        <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-50 transition"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handlePay}
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-5 py-2.5 text-xs font-bold text-white shadow-md hover:bg-teal-700 transition disabled:opacity-50"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Processing...
              </>
            ) : (
              <>
                <CheckCircle2 className="h-4 w-4" />
                {isStaff ? 'Confirm Payment Received' : `Pay ${formatCurrency(feeAmount)}`}
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
