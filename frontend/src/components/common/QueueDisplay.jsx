import React, { useEffect, useRef, useState } from 'react';
import {
  RiPulseLine,
  RiTicket2Line,
  RiUserFollowLine,
  RiTimeLine,
  RiCheckDoubleLine,
} from 'react-icons/ri';
import StatusBadge from './StatusBadge';

function formatToken(token) {
  if (token === null || token === undefined || token === '') return '--';
  return `#${token}`;
}

const QueueDisplay = ({
  currentToken = null,
  yourToken = null,
  peopleAhead = null,
  totalAhead = null,
  estimatedWait = null,
  totalTokens = null,
  completedCount = 0,
  progress = null,
  status = 'waiting',
  doctorName = '',
  specialization = '',
  queueDate = '',
  isLive = true,
  className = '',
}) => {
  const [pulseUpdate, setPulseUpdate] = useState(false);
  const prevStateRef = useRef({ currentToken, peopleAhead: peopleAhead ?? totalAhead });

  const resolvedAhead = (() => {
    const explicit = peopleAhead ?? totalAhead;
    if (explicit !== null && explicit !== undefined) return Math.max(0, Number(explicit));
    if (
      yourToken !== null &&
      yourToken !== undefined &&
      currentToken !== null &&
      currentToken !== undefined
    ) {
      return Math.max(0, Number(yourToken) - Number(currentToken));
    }
    return null;
  })();

  useEffect(() => {
    const prev = prevStateRef.current;
    if (
      prev.currentToken !== currentToken ||
      prev.peopleAhead !== resolvedAhead
    ) {
      setPulseUpdate(true);
      prevStateRef.current = { currentToken, peopleAhead: resolvedAhead };
      const timer = setTimeout(() => setPulseUpdate(false), 750);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [currentToken, resolvedAhead]);

  const normalizedStatus = String(status || '').toLowerCase();
  const isYourTurn =
    normalizedStatus === 'called' ||
    normalizedStatus === 'in-progress' ||
    (yourToken !== null &&
      yourToken !== undefined &&
      currentToken !== null &&
      currentToken !== undefined &&
      Number(yourToken) === Number(currentToken));

  const computedProgress = (() => {
    if (typeof progress === 'number' && !Number.isNaN(progress)) {
      return Math.min(100, Math.max(0, Math.round(progress)));
    }
    if (normalizedStatus === 'completed' || isYourTurn) {
      return 100;
    }
    if (yourToken && Number(yourToken) > 0 && currentToken !== null && currentToken !== undefined) {
      const ratio = (Number(currentToken) / Number(yourToken)) * 100;
      return Math.min(96, Math.max(6, Math.round(ratio)));
    }
    if (totalTokens && Number(totalTokens) > 0) {
      const ratio = (Number(completedCount || 0) / Number(totalTokens)) * 100;
      return Math.min(100, Math.max(0, Math.round(ratio)));
    }
    return 0;
  })();

  return (
    <div
      className={`bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden transition-all duration-300 ${
        pulseUpdate ? 'ring-4 ring-teal-400/35 border-teal-300' : ''
      } ${className}`}
    >
      {/* Header Bar */}
      <div className="px-5 sm:px-6 py-4 bg-gradient-to-r from-teal-600 to-teal-700 text-white flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            {isLive && (
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-white/15 text-[11px] font-semibold uppercase tracking-wider">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-300 opacity-80" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400" />
                </span>
                Live Queue
              </span>
            )}
            {queueDate && (
              <span className="text-xs text-teal-100">{queueDate}</span>
            )}
          </div>
          {doctorName && (
            <h3 className="mt-1 text-base sm:text-lg font-bold truncate">
              {/^dr\.?\s/i.test(doctorName) ? doctorName : `Dr. ${doctorName}`}
              {specialization && (
                <span className="font-normal text-teal-100 text-sm ml-2">
                  &bull; {specialization}
                </span>
              )}
            </h3>
          )}
        </div>

        {status && <StatusBadge status={status} size="sm" />}
      </div>

      {/* Turn Alert Banner */}
      {isYourTurn && (
        <div className="px-5 py-3 bg-emerald-50 border-b border-emerald-200 flex items-center gap-2.5 text-emerald-800 animate-pulse">
          <RiCheckDoubleLine className="w-5 h-5 text-emerald-600 flex-shrink-0" />
          <p className="text-sm font-semibold">
            {normalizedStatus === 'in-progress'
              ? 'Your consultation is currently in progress.'
              : "It's your turn! Please proceed to the consultation room."}
          </p>
        </div>
      )}

      {/* Main Token Grid */}
      <div className="p-5 sm:p-6 space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Current Token Serving (Prominent) */}
          <div
            className={`md:col-span-1 rounded-2xl p-5 text-center border transition-all duration-500 ${
              pulseUpdate
                ? 'bg-teal-600 text-white border-teal-600 scale-[1.03] shadow-lg shadow-teal-600/25'
                : 'bg-gradient-to-br from-teal-50 to-cyan-50/70 border-teal-200 text-slate-900'
            }`}
          >
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider opacity-80">
              <RiPulseLine className="w-4 h-4" />
              <span>Now Serving</span>
            </div>
            <div className="mt-2 text-5xl sm:text-6xl font-extrabold tracking-tight tabular-nums">
              {formatToken(currentToken)}
            </div>
            <p
              className={`mt-1.5 text-xs ${
                pulseUpdate ? 'text-teal-100' : 'text-slate-500'
              }`}
            >
              Current Token Number
            </p>
          </div>

          {/* Your Token + People Ahead */}
          <div className="md:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div
              className={`rounded-2xl p-5 border flex flex-col justify-between transition-all duration-300 ${
                isYourTurn
                  ? 'bg-emerald-50 border-emerald-300 shadow-sm'
                  : 'bg-slate-50/80 border-slate-200'
              }`}
            >
              <div className="flex items-center justify-between text-slate-500">
                <span className="text-xs font-semibold uppercase tracking-wider">
                  Your Token
                </span>
                <RiTicket2Line className="w-5 h-5 text-teal-600" />
              </div>
              <div className="mt-3 text-3xl sm:text-4xl font-bold text-slate-900 tabular-nums">
                {formatToken(yourToken)}
              </div>
              <p className="mt-1 text-xs text-slate-500">
                {yourToken ? 'Assigned queue ticket' : 'Not checked in yet'}
              </p>
            </div>

            <div className="rounded-2xl p-5 border border-slate-200 bg-slate-50/80 flex flex-col justify-between transition-all duration-300">
              <div className="flex items-center justify-between text-slate-500">
                <span className="text-xs font-semibold uppercase tracking-wider">
                  People Ahead
                </span>
                <RiUserFollowLine className="w-5 h-5 text-indigo-600" />
              </div>
              <div className="mt-3 text-3xl sm:text-4xl font-bold text-slate-900 tabular-nums">
                {resolvedAhead !== null ? resolvedAhead : '--'}
              </div>
              <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                <RiTimeLine className="w-3.5 h-3.5 text-slate-400" />
                <span>
                  {estimatedWait !== null && estimatedWait !== undefined
                    ? `Est. wait ~${estimatedWait} min`
                    : resolvedAhead === 0
                    ? 'Next up in line'
                    : 'Waiting in queue'}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Queue Progress Bar */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs font-medium text-slate-600">
            <span>Queue Progress</span>
            <span className="font-semibold text-teal-700 tabular-nums">
              {computedProgress}%
            </span>
          </div>
          <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden border border-slate-200/70">
            <div
              role="progressbar"
              aria-valuenow={computedProgress}
              aria-valuemin={0}
              aria-valuemax={100}
              style={{ width: `${computedProgress}%` }}
              className={`h-full rounded-full transition-all duration-700 ease-out ${
                isYourTurn
                  ? 'bg-gradient-to-r from-emerald-500 to-teal-500'
                  : 'bg-gradient-to-r from-teal-500 to-cyan-500'
              }`}
            />
          </div>
        </div>
      </div>
    </div>
  );
};

export default QueueDisplay;
