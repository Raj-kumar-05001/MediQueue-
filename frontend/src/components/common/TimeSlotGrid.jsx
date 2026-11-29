import React from 'react';
import { FiClock, FiCheck } from 'react-icons/fi';
import EmptyState from './EmptyState';

function formatTimeLabel(timeStr, use12Hour = true) {
  if (!timeStr || typeof timeStr !== 'string') return '';
  const match = timeStr.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return timeStr;
  if (!use12Hour) {
    return `${String(match[1]).padStart(2, '0')}:${match[2]}`;
  }
  const hour24 = Number(match[1]);
  const minutes = match[2];
  const period = hour24 >= 12 ? 'PM' : 'AM';
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${hour12}:${minutes} ${period}`;
}

function isSlotSelected(slot, selectedSlot) {
  if (!selectedSlot || !slot) return false;
  if (typeof selectedSlot === 'string') {
    return slot.start === selectedSlot;
  }
  if (selectedSlot.start && selectedSlot.end && slot.end) {
    return slot.start === selectedSlot.start && slot.end === selectedSlot.end;
  }
  return slot.start === selectedSlot.start;
}

const TimeSlotGrid = ({
  slots = [],
  selectedSlot = null,
  onSelect,
  loading = false,
  emptyMessage = 'No time slots available for this date',
  format12Hour = true,
  showLegend = true,
  className = '',
}) => {
  if (loading) {
    return (
      <div
        className={`grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-3 ${className}`}
      >
        {Array.from({ length: 8 }).map((_, idx) => (
          <div
            key={`slot-skeleton-${idx}`}
            className="h-14 rounded-xl bg-slate-100 border border-slate-200 animate-pulse"
          />
        ))}
      </div>
    );
  }

  if (!Array.isArray(slots) || slots.length === 0) {
    return (
      <EmptyState
        icon={FiClock}
        title="No slots available"
        message={emptyMessage}
        className={className}
      />
    );
  }

  return (
    <div className={`space-y-4 ${className}`}>
      {showLegend && (
        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-teal-50 border border-teal-300" />
            Available
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-teal-600 border border-teal-600" />
            Selected
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-slate-100 border border-slate-300" />
            Booked
          </span>
        </div>
      )}

      <div
        role="radiogroup"
        aria-label="Available appointment time slots"
        className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-3"
      >
        {slots.map((slot, idx) => {
          const available = slot.isAvailable !== false;
          const selected = available && isSlotSelected(slot, selectedSlot);
          const startLabel = formatTimeLabel(slot.start, format12Hour);
          const endLabel = slot.end
            ? formatTimeLabel(slot.end, format12Hour)
            : '';

          return (
            <button
              key={`${slot.start}-${slot.end || idx}`}
              type="button"
              role="radio"
              aria-checked={selected}
              disabled={!available}
              onClick={() => available && onSelect?.(slot)}
              className={`relative flex flex-col items-center justify-center px-3 py-2.5 rounded-xl border text-center transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-teal-500 ${
                selected
                  ? 'bg-teal-600 text-white border-teal-600 shadow-md shadow-teal-600/25 ring-2 ring-teal-500 ring-offset-1'
                  : available
                  ? 'bg-teal-50/70 text-teal-800 border-teal-200 hover:bg-teal-100 hover:border-teal-400 hover:-translate-y-0.5'
                  : 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed opacity-70'
              }`}
            >
              {selected && (
                <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-white/20 flex items-center justify-center">
                  <FiCheck className="w-2.5 h-2.5 text-white" />
                </span>
              )}

              <span
                className={`text-sm font-semibold tabular-nums ${
                  !available ? 'line-through' : ''
                }`}
              >
                {startLabel}
              </span>

              {endLabel && (
                <span
                  className={`text-[11px] mt-0.5 tabular-nums ${
                    selected
                      ? 'text-teal-100'
                      : available
                      ? 'text-teal-600/80'
                      : 'text-slate-400'
                  }`}
                >
                  to {endLabel}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default TimeSlotGrid;
