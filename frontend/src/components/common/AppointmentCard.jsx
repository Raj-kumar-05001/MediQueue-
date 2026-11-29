import React from 'react';
import {
  RiStethoscopeLine,
  RiCalendarLine,
  RiTimeLine,
  RiTicket2Line,
  RiRefreshLine,
  RiCloseCircleLine,
  RiUserLine,
} from 'react-icons/ri';
import StatusBadge from './StatusBadge';

const RESCHEDULABLE_STATUSES = ['pending', 'confirmed'];
const CANCELLABLE_STATUSES = ['pending', 'confirmed', 'checked-in', 'in-queue'];
const CHECKED_IN_STATUSES = ['checked-in', 'in-queue', 'in-progress'];

function formatAppointmentDate(dateVal) {
  if (!dateVal) return 'Date TBD';
  const parsed = new Date(dateVal);
  if (Number.isNaN(parsed.getTime())) return String(dateVal);
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(parsed);
}

function formatSlotTime(timeStr) {
  if (!timeStr) return '';
  const match = String(timeStr).trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return timeStr;
  const h24 = Number(match[1]);
  const mins = match[2];
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${mins} ${period}`;
}

const AppointmentCard = ({
  appointment = null,
  doctorName,
  specialization,
  patientName,
  appointmentDate,
  startTime,
  endTime,
  status,
  tokenNumber,
  referenceNumber,
  appointmentType,
  reason,
  showPatient = false,
  onCancel = null,
  onReschedule = null,
  onCheckIn = null,
  onViewDetails = null,
  loading = false,
  className = '',
}) => {
  const doctorObj = appointment?.doctorId;
  const patientObj = appointment?.patientId;

  const resolvedDoctorName =
    doctorName ||
    doctorObj?.userId?.name ||
    doctorObj?.name ||
    'Assigned Doctor';
  const formattedDoctorName = /^dr\.?\s/i.test(resolvedDoctorName)
    ? resolvedDoctorName
    : `Dr. ${resolvedDoctorName}`;

  const resolvedSpecialization =
    specialization || doctorObj?.specialization || 'General Consultation';
  const doctorAvatar =
    doctorObj?.profileImage || doctorObj?.userId?.profileImage || '';
  const resolvedPatientName = patientName || patientObj?.name || '';

  const resolvedDate = appointmentDate || appointment?.appointmentDate;
  const resolvedStart = startTime || appointment?.startTime;
  const resolvedEnd = endTime || appointment?.endTime;
  const resolvedStatus = (status || appointment?.status || 'pending').toLowerCase();
  const resolvedToken = tokenNumber ?? appointment?.tokenNumber;
  const resolvedRef = referenceNumber || appointment?.referenceNumber;
  const resolvedType = appointmentType || appointment?.appointmentType || 'scheduled';
  const resolvedReason = reason || appointment?.reason;

  const showToken =
    resolvedToken !== undefined &&
    resolvedToken !== null &&
    resolvedToken !== '' &&
    (CHECKED_IN_STATUSES.includes(resolvedStatus) ||
      (Number(resolvedToken) > 0 &&
        !['pending', 'confirmed', 'cancelled'].includes(resolvedStatus)));

  const canReschedule =
    typeof onReschedule === 'function' &&
    RESCHEDULABLE_STATUSES.includes(resolvedStatus);
  const canCancel =
    typeof onCancel === 'function' &&
    CANCELLABLE_STATUSES.includes(resolvedStatus);
  const canCheckIn =
    typeof onCheckIn === 'function' && resolvedStatus === 'confirmed';

  const timeRangeDisplay = resolvedStart
    ? resolvedEnd
      ? `${formatSlotTime(resolvedStart)} – ${formatSlotTime(resolvedEnd)}`
      : formatSlotTime(resolvedStart)
    : resolvedType === 'walk-in'
    ? 'Walk-in Queue'
    : 'Time TBD';

  return (
    <div
      className={`bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm hover:shadow-md hover:border-teal-200/80 transition-all duration-200 ${className}`}
    >
      {/* Top Row: Doctor + Status + Token */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3.5 min-w-0">
          {doctorAvatar ? (
            <img
              src={doctorAvatar}
              alt={formattedDoctorName}
              className="w-12 h-12 rounded-xl object-cover ring-2 ring-teal-50 flex-shrink-0"
            />
          ) : (
            <div className="w-12 h-12 rounded-xl bg-teal-50 border border-teal-100 text-teal-600 flex items-center justify-center flex-shrink-0">
              <RiStethoscopeLine className="w-6 h-6" />
            </div>
          )}

          <div className="min-w-0">
            <h3 className="text-base font-bold text-slate-900 truncate">
              {formattedDoctorName}
            </h3>
            <p className="text-sm font-medium text-teal-600 truncate">
              {resolvedSpecialization}
            </p>
            {resolvedRef && (
              <p className="text-xs text-slate-400 mt-0.5 font-mono">
                Ref: {resolvedRef}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {showToken && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-indigo-600 text-white shadow-sm">
              <RiTicket2Line className="w-3.5 h-3.5" />
              Token #{resolvedToken}
            </span>
          )}
          <StatusBadge status={resolvedStatus} size="sm" />
        </div>
      </div>

      {/* Patient Info (when shown in staff views) */}
      {showPatient && resolvedPatientName && (
        <div className="mt-3 pt-3 border-t border-slate-100 flex items-center gap-2 text-sm text-slate-700">
          <RiUserLine className="w-4 h-4 text-slate-400" />
          <span className="font-medium">Patient:</span>
          <span>{resolvedPatientName}</span>
        </div>
      )}

      {/* Date & Time Slot Row */}
      <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5 bg-slate-50/80 rounded-xl p-3 border border-slate-100">
        <div className="flex items-center gap-2 text-sm text-slate-700">
          <RiCalendarLine className="w-4 h-4 text-teal-600 flex-shrink-0" />
          <span className="font-medium truncate">
            {formatAppointmentDate(resolvedDate)}
          </span>
        </div>
        <div className="flex items-center gap-2 text-sm text-slate-700">
          <RiTimeLine className="w-4 h-4 text-teal-600 flex-shrink-0" />
          <span className="font-medium truncate">{timeRangeDisplay}</span>
        </div>
      </div>

      {resolvedReason && (
        <p className="mt-3 text-xs sm:text-sm text-slate-500 line-clamp-2">
          <span className="font-medium text-slate-600">Reason: </span>
          {resolvedReason}
        </p>
      )}

      {/* Action Buttons */}
      {(canReschedule || canCancel || canCheckIn || onViewDetails) && (
        <div className="mt-4 pt-3.5 border-t border-slate-100 flex flex-wrap items-center justify-end gap-2">
          {onViewDetails && (
            <button
              type="button"
              onClick={() => onViewDetails(appointment)}
              className="px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-300 transition-colors"
            >
              View Details
            </button>
          )}

          {canCheckIn && (
            <button
              type="button"
              disabled={loading}
              onClick={() => onCheckIn(appointment)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-50 transition-all"
            >
              <RiTicket2Line className="w-4 h-4" />
              Check In
            </button>
          )}

          {canReschedule && (
            <button
              type="button"
              disabled={loading}
              onClick={() => onReschedule(appointment)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold text-teal-700 bg-teal-50 border border-teal-200 hover:bg-teal-100 focus:outline-none focus:ring-2 focus:ring-teal-500 disabled:opacity-50 transition-all"
            >
              <RiRefreshLine className="w-4 h-4" />
              Reschedule
            </button>
          )}

          {canCancel && (
            <button
              type="button"
              disabled={loading}
              onClick={() => onCancel(appointment)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold text-rose-600 bg-rose-50 border border-rose-200 hover:bg-rose-100 focus:outline-none focus:ring-2 focus:ring-rose-500 disabled:opacity-50 transition-all"
            >
              <RiCloseCircleLine className="w-4 h-4" />
              Cancel
            </button>
          )}
        </div>
      )}
    </div>
  );
};

export default AppointmentCard;
