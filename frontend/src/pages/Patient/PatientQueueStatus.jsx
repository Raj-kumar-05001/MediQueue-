import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  Clock,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Users,
  Stethoscope,
  Volume2,
  Calendar,
  Wifi,
  WifiOff,
  ChevronRight,
} from 'lucide-react';

import DashboardLayout from '../../components/DashboardLayout';
import { PATIENT_MENU_ITEMS } from './PatientDashboard';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../hooks/useSocket';
import queueService from '../../services/queueService';
import { formatTime12h, getDoctorName } from '../../utils/formatters';

export default function PatientQueueStatus() {
  const { user } = useAuth();
  const { socket, isConnected } = useSocket();

  const [queueData, setQueueData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState(new Date());

  const fetchStatus = useCallback(async () => {
    try {
      const res = await queueService.getQueueStatus();
      setQueueData(res?.data || null);
      setLastUpdated(new Date());
    } catch (err) {
      setQueueData(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStatus();
  }, [fetchStatus]);

  // Real-time socket subscriptions
  useEffect(() => {
    if (!socket) return;

    const handleQueueChange = () => {
      fetchStatus();
    };

    socket.on('queue:updated', handleQueueChange);
    socket.on('queue:patientCalled', handleQueueChange);
    socket.on('queue:positionUpdate', handleQueueChange);

    return () => {
      socket.off('queue:updated', handleQueueChange);
      socket.off('queue:patientCalled', handleQueueChange);
      socket.off('queue:positionUpdate', handleQueueChange);
    };
  }, [socket, fetchStatus]);

  const tokenNumber = queueData?.tokenNumber;
  const currentToken = queueData?.currentToken;
  const position = queueData?.position || 1;
  const patientsAhead = Math.max(0, position - 1);
  const estimatedWait = queueData?.estimatedWait || patientsAhead * 15;
  const status = queueData?.status || 'waiting';

  const isCalled = status === 'called';
  const isInProgress = status === 'in-progress';
  const isCompleted = status === 'completed';

  return (
    <DashboardLayout
      title="Live Queue Tracker"
      subtitle="Monitor your consultation queue and token status in real time."
      menuItems={PATIENT_MENU_ITEMS}
      actions={
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs text-slate-600 shadow-sm">
            {isConnected ? (
              <>
                <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                <span className="font-semibold text-emerald-700">Live Socket Active</span>
              </>
            ) : (
              <>
                <span className="h-2 w-2 rounded-full bg-amber-500" />
                <span className="font-semibold text-amber-700">Connecting...</span>
              </>
            )}
          </div>
          <button
            type="button"
            onClick={fetchStatus}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 transition-colors"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      }
    >
      <div className="max-w-4xl mx-auto space-y-6">
        {!queueData && !loading ? (
          <div className="rounded-3xl bg-white border border-slate-200/80 p-12 text-center shadow-sm">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
              <Activity className="h-8 w-8" />
            </div>
            <h3 className="mt-4 text-xl font-extrabold text-slate-900">
              No Active Clinic Queue Token
            </h3>
            <p className="mt-2 text-sm text-slate-600 max-w-md mx-auto">
              You are not currently checked into any doctor's queue today. When you arrive at
              the clinic and the receptionist checks you in, your live token and queue position
              will appear here automatically.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <Link
                to="/patient/appointments"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 transition-colors"
              >
                View Today's Appointments
              </Link>
              <Link
                to="/doctors"
                className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-teal-700 transition-colors shadow-sm"
              >
                Browse & Book Doctor
              </Link>
            </div>
          </div>
        ) : (
          <>
            {/* Callout alert when called */}
            {isCalled && (
              <div className="rounded-3xl bg-gradient-to-r from-amber-500 to-orange-500 p-6 text-white shadow-xl animate-bounce">
                <div className="flex items-center gap-3">
                  <Volume2 className="h-8 w-8 shrink-0" />
                  <div>
                    <h2 className="text-xl font-extrabold">Your Token is Being Called!</h2>
                    <p className="text-sm text-amber-100">
                      Please proceed to the consultation room for your doctor now.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Token Hero Banner */}
            <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-teal-700 via-teal-800 to-slate-900 p-8 sm:p-10 text-white shadow-medical-lg">
              <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-8">
                <div className="space-y-3">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 backdrop-blur-md px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-teal-100">
                    <span className="h-2 w-2 rounded-full bg-emerald-400 animate-ping" />
                    Today's Clinic Queue
                  </span>
                  <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                    {queueData?.doctor?.name || queueData?.doctor?.userId?.name || 'Doctor Consultation'}
                  </h2>
                  <p className="text-sm text-teal-200">
                    {queueData?.doctor?.specialization || 'Clinic Department'}
                  </p>
                </div>

                {/* Big Token Number Display */}
                <div className="flex flex-col items-center justify-center rounded-3xl bg-white/10 backdrop-blur-md border border-white/20 p-6 sm:p-8 min-w-[200px] text-center shadow-inner">
                  <span className="text-xs font-bold uppercase tracking-wider text-teal-200">
                    Your Daily Token
                  </span>
                  <span className="mt-1 text-5xl sm:text-6xl font-black text-white tabular-nums tracking-tight">
                    #{tokenNumber}
                  </span>
                  <span className="mt-2 text-xs font-semibold px-2.5 py-0.5 rounded-full bg-white/20 capitalize text-teal-100">
                    {status}
                  </span>
                </div>
              </div>

              {/* Progress Counters Strip */}
              <div className="mt-8 pt-6 border-t border-white/15 grid grid-cols-3 gap-4 text-center">
                <div className="rounded-2xl bg-white/5 p-4">
                  <p className="text-xs uppercase text-teal-200 font-semibold">Currently Serving</p>
                  <p className="text-2xl sm:text-3xl font-extrabold text-amber-300 mt-1">
                    {currentToken ? `#${currentToken}` : '—'}
                  </p>
                </div>

                <div className="rounded-2xl bg-white/5 p-4">
                  <p className="text-xs uppercase text-teal-200 font-semibold">People Ahead</p>
                  <p className="text-2xl sm:text-3xl font-extrabold text-white mt-1">
                    {patientsAhead}
                  </p>
                </div>

                <div className="rounded-2xl bg-white/5 p-4">
                  <p className="text-xs uppercase text-teal-200 font-semibold">Est. Wait</p>
                  <p className="text-2xl sm:text-3xl font-extrabold text-teal-100 mt-1">
                    ~{estimatedWait} <span className="text-sm font-medium">min</span>
                  </p>
                </div>
              </div>
            </div>

            {/* Queue Instructions */}
            <div className="rounded-2xl bg-white border border-slate-200/80 p-6 shadow-sm space-y-3">
              <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Clock className="h-4 w-4 text-teal-600" /> Clinic Queue Guidelines
              </h4>
              <ul className="text-xs text-slate-600 space-y-2 list-disc pl-5">
                <li>Keep this page open on your phone or tablet while waiting in the reception lobby.</li>
                <li>Your queue token and position update in real time via live WebSocket connection.</li>
                <li>When your token turns to <strong>Called</strong>, head immediately to the consultation room.</li>
                <li>If you step away, please inform the receptionist desk so your token is not marked as skipped.</li>
              </ul>
              <p className="text-[11px] text-slate-400 pt-2 border-t border-slate-100">
                Last synchronized: {lastUpdated.toLocaleTimeString()}
              </p>
            </div>
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
