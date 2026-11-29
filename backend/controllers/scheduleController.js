const mongoose = require('mongoose');
const { Schedule, ScheduleException, Doctor, Appointment } = require('../models');
const { generateSlots, getClinicDate } = require('../utils/helpers');
const { ErrorResponse } = require('../middleware/errorHandler');

const TIME_FORMAT_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;
const DATE_FORMAT_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Convert an "H:MM" or "HH:MM" time string into minutes from midnight.
 * Returns null if invalid.
 */
function parseTimeToMinutes(timeStr) {
  if (typeof timeStr !== 'string') return null;
  const match = timeStr.trim().match(/^(\d{1,2}):([0-5]\d)$/);
  if (!match) return null;

  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours < 0 || hours > 23) return null;

  return hours * 60 + minutes;
}

/**
 * Parse a date string or Date object into canonical UTC day bounds and weekday.
 * When strictDateOnly is true, only exact "YYYY-MM-DD" calendar dates are accepted.
 */
function parseUtcDate(input, { strictDateOnly = false } = {}) {
  if (input === undefined || input === null || input === '') {
    return null;
  }

  let year;
  let month;
  let day;

  if (typeof input === 'string') {
    const trimmed = input.trim();
    const dateOnlyMatch = trimmed.match(DATE_FORMAT_REGEX);

    if (dateOnlyMatch) {
      year = Number(dateOnlyMatch[1]);
      month = Number(dateOnlyMatch[2]);
      day = Number(dateOnlyMatch[3]);
    } else if (strictDateOnly) {
      return null;
    } else {
      const parsed = new Date(trimmed);
      if (Number.isNaN(parsed.getTime())) return null;
      year = parsed.getUTCFullYear();
      month = parsed.getUTCMonth() + 1;
      day = parsed.getUTCDate();
    }
  } else if (input instanceof Date) {
    if (strictDateOnly || Number.isNaN(input.getTime())) return null;
    year = input.getUTCFullYear();
    month = input.getUTCMonth() + 1;
    day = input.getUTCDate();
  } else {
    return null;
  }

  const startOfDay = new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0));

  // Verify calendar rollover did not occur (e.g. rejecting 2026-02-30)
  if (
    startOfDay.getUTCFullYear() !== year ||
    startOfDay.getUTCMonth() !== month - 1 ||
    startOfDay.getUTCDate() !== day
  ) {
    return null;
  }

  const endOfDay = new Date(Date.UTC(year, month - 1, day, 23, 59, 59, 999));
  const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

  return {
    dateStr,
    startOfDay,
    endOfDay,
    dayOfWeek: startOfDay.getUTCDay(),
  };
}

/**
 * Validate doctorId format, confirm doctor existence, and enforce ownership for doctor users.
 */
async function findDoctorAndAuthorize(doctorId, user = null, requireOwnership = false) {
  if (!mongoose.Types.ObjectId.isValid(doctorId)) {
    throw new ErrorResponse('Invalid doctor ID', 400);
  }

  const doctor = await Doctor.findById(doctorId);
  if (!doctor) {
    throw new ErrorResponse('Doctor not found', 404);
  }

  if (requireOwnership && user && user.role === 'doctor') {
    const authUserId = String(user._id || user.id);
    if (String(doctor.userId) !== authUserId) {
      throw new ErrorResponse("Not authorized to manage another doctor's schedule", 403);
    }
  }

  return doctor;
}

/**
 * Normalize and validate a single weekly day configuration item.
 */
function normalizeAndValidateDayConfig(item, index) {
  if (!item || typeof item !== 'object' || Array.isArray(item)) {
    throw new ErrorResponse(`Schedule entry at index ${index} must be an object`, 400);
  }

  const { dayOfWeek } = item;
  if (typeof dayOfWeek !== 'number' || !Number.isInteger(dayOfWeek) || dayOfWeek < 0 || dayOfWeek > 6) {
    throw new ErrorResponse(
      `Schedule entry at index ${index}: dayOfWeek must be an integer between 0 (Sunday) and 6 (Saturday)`,
      400
    );
  }

  const isAvailable = item.isAvailable === undefined ? true : item.isAvailable;
  if (typeof isAvailable !== 'boolean') {
    throw new ErrorResponse(`Schedule entry at index ${index}: isAvailable must be a boolean`, 400);
  }

  // Allow omitting startTime/endTime only when explicitly marking the day unavailable
  let startTime = typeof item.startTime === 'string' ? item.startTime.trim() : item.startTime;
  let endTime = typeof item.endTime === 'string' ? item.endTime.trim() : item.endTime;

  if (!isAvailable && (startTime === undefined || startTime === null || startTime === '')) {
    startTime = '09:00';
  }
  if (!isAvailable && (endTime === undefined || endTime === null || endTime === '')) {
    endTime = '17:00';
  }

  if (typeof startTime !== 'string' || !TIME_FORMAT_REGEX.test(startTime)) {
    throw new ErrorResponse(
      `Schedule entry at index ${index}: startTime must be in HH:MM 24-hour format`,
      400
    );
  }
  if (typeof endTime !== 'string' || !TIME_FORMAT_REGEX.test(endTime)) {
    throw new ErrorResponse(
      `Schedule entry at index ${index}: endTime must be in HH:MM 24-hour format`,
      400
    );
  }

  const startMin = parseTimeToMinutes(startTime);
  const endMin = parseTimeToMinutes(endTime);

  if (isAvailable ? startMin >= endMin : startMin > endMin) {
    throw new ErrorResponse(
      `Schedule entry at index ${index}: startTime must be before endTime`,
      400
    );
  }

  const rawBreakStart =
    typeof item.breakStart === 'string' ? item.breakStart.trim() : item.breakStart;
  const rawBreakEnd = typeof item.breakEnd === 'string' ? item.breakEnd.trim() : item.breakEnd;
  const breakStart = rawBreakStart ? rawBreakStart : null;
  const breakEnd = rawBreakEnd ? rawBreakEnd : null;

  if ((breakStart && !breakEnd) || (!breakStart && breakEnd)) {
    throw new ErrorResponse(
      `Schedule entry at index ${index}: both breakStart and breakEnd must be provided together`,
      400
    );
  }

  if (breakStart && breakEnd) {
    if (!TIME_FORMAT_REGEX.test(breakStart) || !TIME_FORMAT_REGEX.test(breakEnd)) {
      throw new ErrorResponse(
        `Schedule entry at index ${index}: breakStart and breakEnd must be in HH:MM 24-hour format`,
        400
      );
    }

    const breakStartMin = parseTimeToMinutes(breakStart);
    const breakEndMin = parseTimeToMinutes(breakEnd);

    if (breakStartMin >= breakEndMin) {
      throw new ErrorResponse(
        `Schedule entry at index ${index}: breakStart must be before breakEnd`,
        400
      );
    }

    if (startMin < endMin && (breakStartMin < startMin || breakEndMin > endMin)) {
      throw new ErrorResponse(
        `Schedule entry at index ${index}: break window must fall within startTime and endTime`,
        400
      );
    }
  }

  let maxAppointments = item.maxAppointments;
  if (maxAppointments !== undefined && maxAppointments !== null) {
    if (
      typeof maxAppointments !== 'number' ||
      !Number.isInteger(maxAppointments) ||
      maxAppointments < 1
    ) {
      throw new ErrorResponse(
        `Schedule entry at index ${index}: maxAppointments must be an integer of at least 1`,
        400
      );
    }
  }

  return {
    dayOfWeek,
    startTime,
    endTime,
    breakStart,
    breakEnd,
    isAvailable,
    maxAppointments,
  };
}

/**
 * Determine whether a generated slot overlaps or matches any non-cancelled appointment.
 */
function isSlotBooked(slot, bookedRanges) {
  const slotStart = parseTimeToMinutes(slot.start);
  const slotEnd = parseTimeToMinutes(slot.end);

  return bookedRanges.some((appt) => {
    if (appt.startMin === null) return false;
    if (appt.endMin !== null && appt.endMin > appt.startMin) {
      return slotStart < appt.endMin && slotEnd > appt.startMin;
    }
    return slotStart === appt.startMin;
  });
}

/**
 * @desc    Create or update weekly schedule for a doctor (upserts each day)
 * @route   POST /api/schedules/:doctorId
 * @access  Private (Doctor/Admin)
 */
const setSchedule = async (req, res, next) => {
  try {
    const { doctorId } = req.params;
    await findDoctorAndAuthorize(doctorId, req.user, true);

    const rawDays = Array.isArray(req.body)
      ? req.body
      : req.body?.schedules ?? req.body?.days;

    if (!Array.isArray(rawDays) || rawDays.length === 0) {
      return next(
        new ErrorResponse('Please provide a non-empty array of day schedule configurations', 400)
      );
    }

    const seenDays = new Set();
    const normalizedDays = rawDays.map((item, idx) => {
      const normalized = normalizeAndValidateDayConfig(item, idx);
      if (seenDays.has(normalized.dayOfWeek)) {
        throw new ErrorResponse(
          `Duplicate dayOfWeek '${normalized.dayOfWeek}' in schedule configuration`,
          400
        );
      }
      seenDays.add(normalized.dayOfWeek);
      return normalized;
    });

    await Promise.all(
      normalizedDays.map((dayConfig) => {
        const setFields = {
          doctorId,
          dayOfWeek: dayConfig.dayOfWeek,
          startTime: dayConfig.startTime,
          endTime: dayConfig.endTime,
          breakStart: dayConfig.breakStart,
          breakEnd: dayConfig.breakEnd,
          isAvailable: dayConfig.isAvailable,
        };

        const updateOp = { $set: setFields };
        if (dayConfig.maxAppointments === null) {
          updateOp.$unset = { maxAppointments: '' };
        } else if (dayConfig.maxAppointments !== undefined) {
          setFields.maxAppointments = dayConfig.maxAppointments;
        }

        return Schedule.findOneAndUpdate({ doctorId, dayOfWeek: dayConfig.dayOfWeek }, updateOp, {
          new: true,
          upsert: true,
          runValidators: true,
          setDefaultsOnInsert: true,
        });
      })
    );

    const schedules = await Schedule.find({ doctorId }).sort({ dayOfWeek: 1 });

    res.status(200).json({
      success: true,
      message: 'Weekly schedule updated successfully',
      count: schedules.length,
      data: schedules,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get a doctor's weekly schedule
 * @route   GET /api/schedules/:doctorId
 * @access  Public
 */
const getSchedule = async (req, res, next) => {
  try {
    const { doctorId } = req.params;
    const doctor = await findDoctorAndAuthorize(doctorId);

    const schedules = await Schedule.find({ doctorId }).sort({ dayOfWeek: 1 });

    res.status(200).json({
      success: true,
      appointmentDuration: doctor.appointmentDuration || 15,
      count: schedules.length,
      data: schedules,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Add a schedule exception (leave or special hours) for a specific date
 * @route   POST /api/schedules/:doctorId/exceptions
 * @access  Private (Doctor/Admin)
 */
const addException = async (req, res, next) => {
  try {
    const { doctorId } = req.params;
    await findDoctorAndAuthorize(doctorId, req.user, true);

    const { exceptionDate, isAvailable = false, reason, startTime, endTime } = req.body || {};

    const parsedDate = parseUtcDate(exceptionDate);
    if (!parsedDate) {
      return next(
        new ErrorResponse('Valid exceptionDate (YYYY-MM-DD or ISO date) is required', 400)
      );
    }

    if (typeof isAvailable !== 'boolean') {
      return next(new ErrorResponse('isAvailable must be a boolean', 400));
    }

    let cleanStartTime;
    let cleanEndTime;

    if (isAvailable) {
      const trimmedStart = typeof startTime === 'string' ? startTime.trim() : startTime;
      const trimmedEnd = typeof endTime === 'string' ? endTime.trim() : endTime;
      const hasStart = Boolean(trimmedStart);
      const hasEnd = Boolean(trimmedEnd);

      if (hasStart !== hasEnd) {
        return next(
          new ErrorResponse('Both startTime and endTime must be provided together', 400)
        );
      }

      if (hasStart && hasEnd) {
        if (!TIME_FORMAT_REGEX.test(trimmedStart) || !TIME_FORMAT_REGEX.test(trimmedEnd)) {
          return next(
            new ErrorResponse('startTime and endTime must be in HH:MM 24-hour format', 400)
          );
        }

        if (parseTimeToMinutes(trimmedStart) >= parseTimeToMinutes(trimmedEnd)) {
          return next(new ErrorResponse('startTime must be before endTime', 400));
        }

        cleanStartTime = trimmedStart;
        cleanEndTime = trimmedEnd;
      }
    }

    const existing = await ScheduleException.findOne({
      doctorId,
      exceptionDate: {
        $gte: parsedDate.startOfDay,
        $lte: parsedDate.endOfDay,
      },
    });

    if (existing) {
      return next(
        new ErrorResponse(`A schedule exception already exists for ${parsedDate.dateStr}`, 409)
      );
    }

    const trimmedReason = typeof reason === 'string' ? reason.trim() : undefined;

    const exception = await ScheduleException.create({
      doctorId,
      exceptionDate: parsedDate.startOfDay,
      isAvailable,
      reason: trimmedReason || (isAvailable ? 'Special Hours' : 'On Leave'),
      startTime: cleanStartTime,
      endTime: cleanEndTime,
    });

    res.status(201).json({
      success: true,
      message: 'Schedule exception added successfully',
      data: exception,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get a doctor's schedule exceptions, optionally filtered by date range
 * @route   GET /api/schedules/:doctorId/exceptions
 * @access  Public
 */
const getExceptions = async (req, res, next) => {
  try {
    const { doctorId } = req.params;
    await findDoctorAndAuthorize(doctorId);

    const startInput = req.query.startDate || req.query.from;
    const endInput = req.query.endDate || req.query.to;

    const dateFilter = {};
    let parsedStart = null;
    let parsedEnd = null;

    if (startInput !== undefined && startInput !== '') {
      parsedStart = parseUtcDate(startInput);
      if (!parsedStart) {
        return next(new ErrorResponse('Invalid startDate format. Expected YYYY-MM-DD', 400));
      }
      dateFilter.$gte = parsedStart.startOfDay;
    }

    if (endInput !== undefined && endInput !== '') {
      parsedEnd = parseUtcDate(endInput);
      if (!parsedEnd) {
        return next(new ErrorResponse('Invalid endDate format. Expected YYYY-MM-DD', 400));
      }
      dateFilter.$lte = parsedEnd.endOfDay;
    }

    if (parsedStart && parsedEnd && parsedStart.startOfDay > parsedEnd.endOfDay) {
      return next(new ErrorResponse('startDate cannot be after endDate', 400));
    }

    const query = { doctorId };
    if (Object.keys(dateFilter).length > 0) {
      query.exceptionDate = dateFilter;
    }

    const exceptions = await ScheduleException.find(query).sort({ exceptionDate: 1 });

    res.status(200).json({
      success: true,
      count: exceptions.length,
      data: exceptions,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Delete a doctor's schedule exception
 * @route   DELETE /api/schedules/:doctorId/exceptions/:exceptionId
 * @access  Private (Doctor/Admin)
 */
const deleteException = async (req, res, next) => {
  try {
    const { doctorId, exceptionId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(exceptionId)) {
      return next(new ErrorResponse('Invalid exception ID', 400));
    }

    await findDoctorAndAuthorize(doctorId, req.user, true);

    const exception = await ScheduleException.findOneAndDelete({
      _id: exceptionId,
      doctorId,
    });

    if (!exception) {
      return next(new ErrorResponse('Schedule exception not found', 404));
    }

    res.status(200).json({
      success: true,
      message: 'Schedule exception deleted successfully',
      data: exception,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Build a consistent JSON payload for slot availability responses.
 */
function buildSlotsPayload({ dateStr, dayOfWeek, duration, slots = [], message = null }) {
  const openCount = Array.isArray(slots) ? slots.filter((s) => s.isAvailable !== false).length : 0;
  return {
    success: true,
    date: dateStr,
    dayOfWeek,
    slotDuration: duration,
    ...(message ? { message } : {}),
    count: openCount,
    totalSlots: Array.isArray(slots) ? slots.length : 0,
    data: slots,
  };
}

/**
 * Determine active shift windows and optional daily appointment cap
 * from the weekday's regular schedule(s) and any date exception.
 */
function resolveDayWorkingWindows(schedules, exception) {
  if (exception && exception.isAvailable) {
    if (exception.startTime && exception.endTime) {
      return {
        shiftWindows: [
          {
            startTime: exception.startTime,
            endTime: exception.endTime,
            breakStart: null,
            breakEnd: null,
          },
        ],
        dayMaxAppointments: null,
      };
    }

    return {
      shiftWindows: schedules.map((s) => ({
        startTime: s.startTime,
        endTime: s.endTime,
        breakStart: s.breakStart,
        breakEnd: s.breakEnd,
      })),
      dayMaxAppointments: null,
    };
  }

  const availableSchedules = schedules.filter((s) => s.isAvailable);
  const dayMaxAppointments =
    availableSchedules.length === 1 && availableSchedules[0].maxAppointments
      ? availableSchedules[0].maxAppointments
      : null;

  return {
    shiftWindows: availableSchedules.map((s) => ({
      startTime: s.startTime,
      endTime: s.endTime,
      breakStart: s.breakStart,
      breakEnd: s.breakEnd,
    })),
    dayMaxAppointments,
  };
}

/**
 * @desc    Compute available appointment slots for a doctor on a given date
 * @route   GET /api/schedules/:doctorId/slots?date=YYYY-MM-DD
 * @access  Public
 */
const getAvailableSlots = async (req, res, next) => {
  try {
    const { doctorId } = req.params;
    const doctor = await findDoctorAndAuthorize(doctorId);

    const parsedDate = parseUtcDate(req.query.date, { strictDateOnly: true });
    if (!parsedDate) {
      return next(
        new ErrorResponse('Query parameter date is required in YYYY-MM-DD format', 400)
      );
    }

    const { dateStr, startOfDay, endOfDay, dayOfWeek } = parsedDate;
    const duration = doctor.appointmentDuration || 15;

    if (!doctor.isActive) {
      return res.status(200).json(
        buildSlotsPayload({
          dateStr,
          dayOfWeek,
          duration,
          message: 'Doctor is currently inactive',
        })
      );
    }

    // a) Find the doctor's schedule for that day of week
    const schedules = await Schedule.find({ doctorId, dayOfWeek }).sort({ startTime: 1 });

    // b) Check for schedule exceptions on that date
    const exception = await ScheduleException.findOne({
      doctorId,
      exceptionDate: { $gte: startOfDay, $lte: endOfDay },
    }).sort({ createdAt: -1 });

    // c) If exception says unavailable, return empty
    if (exception && !exception.isAvailable) {
      return res.status(200).json(
        buildSlotsPayload({
          dateStr,
          dayOfWeek,
          duration,
          message: exception.reason || 'Doctor is unavailable on this date',
        })
      );
    }

    const { shiftWindows, dayMaxAppointments } = resolveDayWorkingWindows(schedules, exception);
    if (shiftWindows.length === 0) {
      return res.status(200).json(
        buildSlotsPayload({
          dateStr,
          dayOfWeek,
          duration,
          message: 'Doctor is not scheduled to work on this day',
        })
      );
    }

    // d) Generate time slots using generateSlots()
    const slotMap = new Map();
    for (const shift of shiftWindows) {
      const generated = generateSlots(
        shift.startTime,
        shift.endTime,
        duration,
        shift.breakStart,
        shift.breakEnd
      );
      for (const slot of generated) {
        const key = `${slot.start}-${slot.end}`;
        if (!slotMap.has(key)) {
          slotMap.set(key, slot);
        }
      }
    }
    const generatedSlots = Array.from(slotMap.values()).sort(
      (a, b) => parseTimeToMinutes(a.start) - parseTimeToMinutes(b.start)
    );

    if (generatedSlots.length === 0) {
      return res.status(200).json(buildSlotsPayload({ dateStr, dayOfWeek, duration }));
    }

    // e) Find existing appointments for that doctor + date that aren't cancelled
    const existingAppointments = await Appointment.find({
      doctorId,
      appointmentDate: { $gte: startOfDay, $lte: endOfDay },
      status: { $ne: 'cancelled' },
    }).select('startTime endTime status appointmentType').lean();

    const isDayMaxReached = dayMaxAppointments !== null && existingAppointments.length >= dayMaxAppointments;

    const bookedRanges = existingAppointments.map((appt) => ({
      startMin: parseTimeToMinutes(appt.startTime),
      endMin: parseTimeToMinutes(appt.endTime),
    }));

    // Check if queried date is today to mark already elapsed time slots as past
    const todayStr = getClinicDate ? getClinicDate() : new Date().toISOString().slice(0, 10);
    const isToday = dateStr === todayStr;
    const now = new Date();
    const currentMinutes = now.getHours() * 60 + now.getMinutes();

    // Mark each slot with precise availability flags
    const allSlots = generatedSlots.map((slot) => {
      const slotStartMin = parseTimeToMinutes(slot.start);
      const isBooked = isSlotBooked(slot, bookedRanges);
      const isPast = isToday && slotStartMin !== null && slotStartMin < currentMinutes;
      const isAvailable = !isBooked && !isPast && !isDayMaxReached;

      return {
        start: slot.start,
        end: slot.end,
        isAvailable,
        isBooked,
        isPast,
        reason: isBooked ? 'Booked' : isPast ? 'Passed' : isDayMaxReached ? 'Full' : 'Available',
      };
    });

    return res.status(200).json(
      buildSlotsPayload({
        dateStr,
        dayOfWeek,
        duration,
        slots: allSlots,
        message: isDayMaxReached
          ? 'Maximum appointment capacity reached for this date'
          : allSlots.filter((s) => s.isAvailable).length === 0
          ? 'No open slots remaining for this date'
          : null,
      })
    );
  } catch (error) {
    next(error);
  }
};

module.exports = {
  setSchedule,
  getSchedule,
  addException,
  getExceptions,
  deleteException,
  getAvailableSlots,
};
