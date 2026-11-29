const crypto = require('crypto');
const mongoose = require('mongoose');
const {
  Appointment,
  Doctor,
  User,
  Schedule,
  ScheduleException,
  Queue,
  QueueEntry,
} = require('../models');
const { ErrorResponse } = require('../middleware/errorHandler');
const {
  asyncHandler,
  getClinicDate,
  formatDate,
  getUtcDayBounds,
  generateAppointmentRef,
  getPagination,
  buildPaginationMeta,
} = require('../utils/helpers');
const { SOCKET_EVENTS, emitToQueue, emitToDashboard } = require('../sockets');

const VALID_APPOINTMENT_STATUSES = [
  'pending',
  'confirmed',
  'checked-in',
  'in-queue',
  'in-progress',
  'completed',
  'cancelled',
  'no-show',
];

const BLOCKING_APPOINTMENT_STATUSES = [
  'pending',
  'confirmed',
  'checked-in',
  'in-queue',
  'in-progress',
  'completed',
];

const CANCELLABLE_STATUSES = ['pending', 'confirmed', 'checked-in', 'in-queue'];
const STAFF_ROLES = ['admin', 'doctor', 'receptionist'];
const TIME_24H_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

const DOCTOR_POPULATE = {
  path: 'doctorId',
  select:
    'userId specialization qualification experience consultationFee appointmentDuration profileImage isActive',
  populate: {
    path: 'userId',
    select: 'name email phone profileImage',
  },
};

const PATIENT_POPULATE = {
  path: 'patientId',
  select: 'name email phone profileImage dateOfBirth gender bloodGroup',
};

/**
 * Safely emit Socket.IO events without failing the HTTP request if io is unavailable.
 */
function emitSocketEvent(req, room, event, payload) {
  try {
    const io = req.app && typeof req.app.get === 'function' ? req.app.get('io') : null;
    if (io && room) {
      io.to(room).emit(event, payload);
    }
  } catch (err) {
    // Non-fatal: real-time notification failures must not break API responses
  }
}

/**
 * Parse a strict "HH:MM" 24-hour string into minutes from midnight.
 */
function parseTimeToMinutes(timeStr) {
  if (typeof timeStr !== 'string') return null;
  const trimmed = timeStr.trim();
  const match = trimmed.match(TIME_24H_REGEX);
  if (!match) return null;

  return Number(match[1]) * 60 + Number(match[2]);
}

/**
 * Format integer minutes from midnight into zero-padded "HH:MM".
 */
function minutesToTime(totalMinutes) {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

/**
 * Get current clinic time in minutes from midnight, honoring CLINIC_TIMEZONE.
 */
function getCurrentClinicMinutes() {
  const tz = process.env.CLINIC_TIMEZONE;
  const now = new Date();

  if (tz) {
    try {
      const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: tz,
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).formatToParts(now);

      const hour = Number(parts.find((p) => p.type === 'hour')?.value);
      const minute = Number(parts.find((p) => p.type === 'minute')?.value);

      if (Number.isFinite(hour) && Number.isFinite(minute)) {
        return (hour % 24) * 60 + minute;
      }
    } catch (err) {
      // Fallback to server local time
    }
  }

  return now.getHours() * 60 + now.getMinutes();
}

/**
 * Build UTC day start/end boundaries and normalized UTC midnight Date from YYYY-MM-DD.
 */
function buildUtcDateInfo(year, month, day) {
  const date = new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0));

  // Verify calendar rollover did not occur (e.g., reject 2026-02-30)
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }

  const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const { start: dayStart, end: dayEnd } = getUtcDayBounds(dateStr);

  return { date, dateStr, dayStart, dayEnd };
}

/**
 * Parse a date string or Date object into normalized UTC midnight + day range.
 */
function parseAppointmentDate(input) {
  if (!input) return null;

  if (typeof input === 'string') {
    const trimmed = input.trim();

    // Direct YYYY-MM-DD
    const dateOnlyMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (dateOnlyMatch) {
      return buildUtcDateInfo(
        Number(dateOnlyMatch[1]),
        Number(dateOnlyMatch[2]),
        Number(dateOnlyMatch[3])
      );
    }

    // ISO midnight timestamp (e.g. 2026-12-01T00:00:00.000Z)
    const utcMidnightMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})T00:00:00(?:\.\d+)?Z$/);
    if (utcMidnightMatch) {
      return buildUtcDateInfo(
        Number(utcMidnightMatch[1]),
        Number(utcMidnightMatch[2]),
        Number(utcMidnightMatch[3])
      );
    }
  }

  const parsed = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }

  // Treat exact UTC midnight timestamps as calendar dates regardless of CLINIC_TIMEZONE
  const isUtcMidnight =
    parsed.getUTCHours() === 0 &&
    parsed.getUTCMinutes() === 0 &&
    parsed.getUTCSeconds() === 0 &&
    parsed.getUTCMilliseconds() === 0;

  let dateStr;
  if (isUtcMidnight) {
    dateStr = parsed.toISOString().slice(0, 10);
  } else if (process.env.CLINIC_TIMEZONE) {
    try {
      dateStr = new Intl.DateTimeFormat('en-CA', {
        timeZone: process.env.CLINIC_TIMEZONE,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(parsed);
    } catch (err) {
      dateStr = formatDate(parsed);
    }
  } else {
    dateStr = formatDate(parsed);
  }

  const [y, m, d] = dateStr.split('-').map(Number);
  return buildUtcDateInfo(y, m, d);
}

/**
 * Validate appointment date and time slot, defaulting endTime from doctor's duration when omitted.
 */
function validateAndNormalizeSlot({
  appointmentDate,
  startTime,
  endTime,
  appointmentType = 'scheduled',
  doctorDuration = 15,
}) {
  if (!['scheduled', 'walk-in'].includes(appointmentType)) {
    throw new ErrorResponse("appointmentType must be either 'scheduled' or 'walk-in'", 400);
  }

  const rawDate = appointmentDate || (appointmentType === 'walk-in' ? getClinicDate() : null);
  if (!rawDate) {
    throw new ErrorResponse('Appointment date is required', 400);
  }

  const dateInfo = parseAppointmentDate(rawDate);
  if (!dateInfo) {
    throw new ErrorResponse('Invalid appointment date. Please provide a valid YYYY-MM-DD date.', 400);
  }

  const todayStr = getClinicDate();
  if (dateInfo.dateStr < todayStr) {
    throw new ErrorResponse('Cannot book or reschedule an appointment for a past date', 400);
  }

  const hasStartTime = startTime !== undefined && startTime !== null && String(startTime).trim() !== '';
  const hasEndTime = endTime !== undefined && endTime !== null && String(endTime).trim() !== '';

  if (appointmentType === 'scheduled' && !hasStartTime) {
    throw new ErrorResponse('Start time is required for scheduled appointments', 400);
  }

  if (!hasStartTime && hasEndTime) {
    throw new ErrorResponse('Start time is required when end time is provided', 400);
  }

  if (!hasStartTime) {
    return {
      ...dateInfo,
      startTime: undefined,
      endTime: undefined,
      startMin: null,
      endMin: null,
    };
  }

  const startMin = parseTimeToMinutes(String(startTime));
  if (startMin === null) {
    throw new ErrorResponse('startTime must be in valid HH:MM 24-hour format (e.g. 09:30)', 400);
  }

  let endMin;
  if (hasEndTime) {
    endMin = parseTimeToMinutes(String(endTime));
    if (endMin === null) {
      throw new ErrorResponse('endTime must be in valid HH:MM 24-hour format (e.g. 09:45)', 400);
    }
    if (endMin <= startMin) {
      throw new ErrorResponse('endTime must be strictly after startTime', 400);
    }
  } else {
    const duration = Number(doctorDuration) || 15;
    endMin = startMin + duration;
    if (endMin > 23 * 60 + 59) {
      throw new ErrorResponse('Calculated appointment end time cannot extend past 23:59', 400);
    }
  }

  if (appointmentType === 'scheduled' && dateInfo.dateStr === todayStr) {
    const currentClinicMin = getCurrentClinicMinutes();
    if (startMin < currentClinicMin) {
      throw new ErrorResponse('Cannot book a time slot that has already passed today', 400);
    }
  }

  return {
    ...dateInfo,
    startTime: minutesToTime(startMin),
    endTime: minutesToTime(endMin),
    startMin,
    endMin,
  };
}

/**
 * Check whether two half-open intervals [startA, endA) and [startB, endB) overlap.
 */
function intervalsOverlap(startA, endA, startB, endB) {
  return startA < endB && endA > startB;
}

/**
 * Validate doctor's availability against ScheduleException and weekly Schedule (when configured).
 */
async function ensureDoctorAvailableForSlot({
  doctor,
  dateInfo,
  startMin,
  endMin,
  appointmentType,
  excludeAppointmentId = null,
}) {
  const dayOfWeek = dateInfo.date.getUTCDay();

  const [exception, availableShifts, hasConfiguredSchedule] = await Promise.all([
    ScheduleException.findOne({
      doctorId: doctor._id,
      exceptionDate: { $gte: dateInfo.dayStart, $lte: dateInfo.dayEnd },
    }).lean(),
    Schedule.find({
      doctorId: doctor._id,
      dayOfWeek,
      isAvailable: true,
    }).lean(),
    Schedule.exists({ doctorId: doctor._id }),
  ]);

  if (exception) {
    if (!exception.isAvailable) {
      const reasonSuffix = exception.reason ? ` (${exception.reason})` : '';
      throw new ErrorResponse(
        `Doctor is unavailable on ${dateInfo.dateStr}${reasonSuffix}`,
        400
      );
    }

    if (
      appointmentType === 'scheduled' &&
      exception.startTime &&
      exception.endTime &&
      startMin !== null &&
      endMin !== null
    ) {
      const exStart = parseTimeToMinutes(exception.startTime);
      const exEnd = parseTimeToMinutes(exception.endTime);
      if (exStart !== null && exEnd !== null && (startMin < exStart || endMin > exEnd)) {
        throw new ErrorResponse(
          `Requested slot falls outside the doctor's available hours (${exception.startTime} - ${exception.endTime}) on ${dateInfo.dateStr}`,
          400
        );
      }
      return;
    }
  }

  // Only enforce weekly Schedule rules when the doctor has configured schedule records
  if (!hasConfiguredSchedule) {
    return;
  }

  if (!availableShifts.length) {
    throw new ErrorResponse(
      `Doctor does not have consulting hours on ${dateInfo.dateStr}`,
      400
    );
  }

  if (appointmentType !== 'scheduled' || startMin === null || endMin === null) {
    return;
  }

  const matchingShift = availableShifts.find((shift) => {
    const shiftStart = parseTimeToMinutes(shift.startTime);
    const shiftEnd = parseTimeToMinutes(shift.endTime);
    if (shiftStart === null || shiftEnd === null) return false;
    if (startMin < shiftStart || endMin > shiftEnd) return false;

    const breakStart = shift.breakStart ? parseTimeToMinutes(shift.breakStart) : null;
    const breakEnd = shift.breakEnd ? parseTimeToMinutes(shift.breakEnd) : null;
    if (
      breakStart !== null &&
      breakEnd !== null &&
      breakStart < breakEnd &&
      intervalsOverlap(startMin, endMin, breakStart, breakEnd)
    ) {
      return false;
    }

    return true;
  });

  if (!matchingShift) {
    throw new ErrorResponse(
      'Requested time slot is outside the doctor\'s working hours or overlaps a scheduled break',
      400
    );
  }

  if (matchingShift.maxAppointments) {
    const shiftStart = parseTimeToMinutes(matchingShift.startTime);
    const shiftEnd = parseTimeToMinutes(matchingShift.endTime);

    const dayAppointments = await Appointment.find({
      doctorId: doctor._id,
      appointmentDate: { $gte: dateInfo.dayStart, $lte: dateInfo.dayEnd },
      status: { $in: BLOCKING_APPOINTMENT_STATUSES },
      ...(excludeAppointmentId ? { _id: { $ne: excludeAppointmentId } } : {}),
    }).select('startTime');

    const shiftBookingCount = dayAppointments.filter((appt) => {
      if (!appt.startTime) return true;
      const apptMin = parseTimeToMinutes(appt.startTime);
      return apptMin !== null && apptMin >= shiftStart && apptMin < shiftEnd;
    }).length;

    if (shiftBookingCount >= matchingShift.maxAppointments) {
      throw new ErrorResponse(
        'Doctor has reached the maximum number of appointments for this shift',
        400
      );
    }
  }
}

/**
 * Check for overlapping doctor appointments and overlapping patient appointments.
 */
async function checkSlotConflicts({
  doctor,
  patientId,
  dateInfo,
  startMin,
  endMin,
  appointmentType,
  excludeAppointmentId = null,
}) {
  const defaultDuration = Number(doctor.appointmentDuration) || 15;
  const excludeFilter = excludeAppointmentId ? { _id: { $ne: excludeAppointmentId } } : {};

  if (startMin !== null && endMin !== null) {
    const [doctorAppointments, patientAppointments] = await Promise.all([
      Appointment.find({
        doctorId: doctor._id,
        appointmentDate: { $gte: dateInfo.dayStart, $lte: dateInfo.dayEnd },
        status: { $in: BLOCKING_APPOINTMENT_STATUSES },
        startTime: { $exists: true, $ne: null },
        ...excludeFilter,
      }).select('startTime endTime').lean(),
      Appointment.find({
        patientId,
        appointmentDate: { $gte: dateInfo.dayStart, $lte: dateInfo.dayEnd },
        status: { $in: BLOCKING_APPOINTMENT_STATUSES },
        startTime: { $exists: true, $ne: null },
        ...excludeFilter,
      }).select('startTime endTime').lean(),
    ]);

    for (const existing of doctorAppointments) {
      const existingStart = parseTimeToMinutes(existing.startTime);
      if (existingStart === null) continue;
      const parsedEnd = existing.endTime ? parseTimeToMinutes(existing.endTime) : null;
      const existingEnd = parsedEnd !== null ? parsedEnd : existingStart + defaultDuration;

      if (intervalsOverlap(startMin, endMin, existingStart, existingEnd)) {
        throw new ErrorResponse(
          'This time slot is already booked for the selected doctor. Please choose another slot.',
          409
        );
      }
    }

    for (const existing of patientAppointments) {
      const existingStart = parseTimeToMinutes(existing.startTime);
      if (existingStart === null) continue;
      const parsedEnd = existing.endTime ? parseTimeToMinutes(existing.endTime) : null;
      const existingEnd = parsedEnd !== null ? parsedEnd : existingStart + defaultDuration;

      if (intervalsOverlap(startMin, endMin, existingStart, existingEnd)) {
        throw new ErrorResponse(
          'Patient already has another appointment scheduled during this time slot.',
          409
        );
      }
    }
  } else if (appointmentType === 'walk-in') {
    const existingWalkIn = await Appointment.findOne({
      patientId,
      doctorId: doctor._id,
      appointmentDate: { $gte: dateInfo.dayStart, $lte: dateInfo.dayEnd },
      appointmentType: 'walk-in',
      status: { $in: BLOCKING_APPOINTMENT_STATUSES },
      ...excludeFilter,
    }).lean();

    if (existingWalkIn) {
      throw new ErrorResponse(
        'Patient already has an active walk-in appointment with this doctor today.',
        409
      );
    }
  }
}

/**
 * Generate a reference number guaranteed not to collide with existing appointments.
 */
async function generateUniqueAppointmentRef() {
  const base = generateAppointmentRef();
  const hex = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `${base}-${hex}`;
}

/**
 * Create an appointment and translate MongoDB duplicate key races into clean HTTP errors.
 */
async function createAppointmentSafely(payload) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await Appointment.create(payload);
    } catch (err) {
      if (err.code === 11000) {
        if (err.keyPattern && err.keyPattern.referenceNumber) {
          payload.referenceNumber = await generateUniqueAppointmentRef();
          continue;
        }
        throw new ErrorResponse(
          'This time slot was just booked by someone else. Please choose another slot.',
          409
        );
      }
      throw err;
    }
  }

  throw new ErrorResponse('Could not generate a unique appointment reference. Please retry.', 500);
}

/**
 * Cancel any active queue entries associated with an appointment and clear Queue.currentEntryId if needed.
 */
async function cancelQueueEntriesForAppointment(appointmentId, req, doctorId) {
  const activeQueueEntries = await QueueEntry.find({
    appointmentId,
    status: { $nin: ['completed', 'cancelled'] },
  });

  if (!activeQueueEntries.length) {
    return;
  }

  for (const entry of activeQueueEntries) {
    entry.status = 'cancelled';
    await entry.save();

    await Queue.updateOne(
      { _id: entry.queueId, currentEntryId: entry._id },
      { $set: { currentEntryId: null } }
    );
  }

  const io = req.app && typeof req.app.get === 'function' ? req.app.get('io') : null;
  if (io) {
    const queuePayload = {
      doctorId: String(doctorId),
      appointmentId: String(appointmentId),
      action: 'entry-cancelled',
      updatedAt: new Date().toISOString(),
    };
    emitToQueue(io, String(doctorId), SOCKET_EVENTS.QUEUE_UPDATED, queuePayload);
    for (const role of STAFF_ROLES) {
      emitToDashboard(io, role, SOCKET_EVENTS.QUEUE_UPDATED, queuePayload);
    }
  }
}

/**
 * Validate and parse comma-separated or single status filter values.
 */
function parseStatusFilter(statusQuery) {
  if (!statusQuery) return null;

  const statuses = String(statusQuery)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  if (!statuses.length) return null;

  for (const s of statuses) {
    if (!VALID_APPOINTMENT_STATUSES.includes(s)) {
      throw new ErrorResponse(
        `Invalid status filter '${s}'. Valid values: ${VALID_APPOINTMENT_STATUSES.join(', ')}`,
        400
      );
    }
  }

  return statuses.length === 1 ? statuses[0] : { $in: statuses };
}

/**
 * Format pagination metadata including both `pages` and `totalPages` for API consistency.
 */
function formatPagination(total, page, limit) {
  const meta = buildPaginationMeta(total, page, limit);
  return {
    ...meta,
    totalPages: meta.pages,
  };
}

/**
 * @desc    Book a new appointment (patient books own, receptionist books for a patient)
 * @route   POST /api/appointments
 * @access  Private (patient, receptionist)
 */
const bookAppointment = asyncHandler(async (req, res, next) => {
  const {
    doctorId,
    patientId: requestedPatientId,
    appointmentDate,
    startTime,
    endTime,
    appointmentType = 'scheduled',
    reason,
    notes,
  } = req.body || {};

  if (!doctorId || !mongoose.Types.ObjectId.isValid(doctorId)) {
    return next(new ErrorResponse('Valid doctorId is required', 400));
  }

  // Resolve and validate patientId based on caller role
  let targetPatientId;
  if (req.user.role === 'patient') {
    if (
      requestedPatientId &&
      String(requestedPatientId) !== String(req.user._id)
    ) {
      return next(
        new ErrorResponse('Patients can only book appointments for themselves', 403)
      );
    }
    targetPatientId = req.user._id;
  } else {
    if (!requestedPatientId || !mongoose.Types.ObjectId.isValid(requestedPatientId)) {
      return next(
        new ErrorResponse('Valid patientId is required when booking for a patient', 400)
      );
    }

    const patient = await User.findById(requestedPatientId).select('role isActive name');
    if (!patient) {
      return next(new ErrorResponse('Patient not found', 404));
    }
    if (patient.role !== 'patient') {
      return next(new ErrorResponse('Specified user is not a patient account', 400));
    }
    if (!patient.isActive) {
      return next(new ErrorResponse('Patient account is inactive', 400));
    }
    targetPatientId = patient._id;
  }

  // Verify doctor exists and is active
  const doctor = await Doctor.findById(doctorId).populate('userId', 'name email isActive');
  if (!doctor) {
    return next(new ErrorResponse('Doctor not found', 404));
  }
  if (!doctor.isActive || (doctor.userId && doctor.userId.isActive === false)) {
    return next(
      new ErrorResponse('Doctor is currently inactive and not accepting appointments', 400)
    );
  }

  // Validate date/time slot
  const slotInfo = validateAndNormalizeSlot({
    appointmentDate,
    startTime,
    endTime,
    appointmentType,
    doctorDuration: doctor.appointmentDuration,
  });

  // Check doctor exceptions and weekly schedule (if configured)
  await ensureDoctorAvailableForSlot({
    doctor,
    dateInfo: slotInfo,
    startMin: slotInfo.startMin,
    endMin: slotInfo.endMin,
    appointmentType,
  });

  // Check both doctor slot availability and patient double-booking
  await checkSlotConflicts({
    doctor,
    patientId: targetPatientId,
    dateInfo: slotInfo,
    startMin: slotInfo.startMin,
    endMin: slotInfo.endMin,
    appointmentType,
  });

  const referenceNumber = await generateUniqueAppointmentRef();

  const appointment = await createAppointmentSafely({
    patientId: targetPatientId,
    doctorId: doctor._id,
    appointmentDate: slotInfo.date,
    startTime: slotInfo.startTime,
    endTime: slotInfo.endTime,
    status: 'confirmed',
    appointmentType,
    reason: reason !== undefined && reason !== null ? String(reason).trim() : undefined,
    notes: notes !== undefined && notes !== null ? String(notes).trim() : undefined,
    referenceNumber,
  });

  const populatedAppointment = await Appointment.findById(appointment._id)
    .populate(PATIENT_POPULATE)
    .populate(DOCTOR_POPULATE);

  emitSocketEvent(req, `user:${targetPatientId}`, 'appointment:booked', {
    appointment: populatedAppointment,
  });
  if (doctor.userId?._id) {
    emitSocketEvent(req, `user:${doctor.userId._id}`, 'appointment:booked', {
      appointment: populatedAppointment,
    });
  }

  return res.status(201).json({
    success: true,
    message: 'Appointment booked and confirmed successfully',
    data: populatedAppointment,
  });
});

/**
 * @desc    Get authenticated patient's own appointments with pagination and status filter
 * @route   GET /api/appointments/my
 * @access  Private (patient)
 */
const getMyAppointments = asyncHandler(async (req, res, next) => {
  const { page, limit, skip } = getPagination(req.query, 10, 100);
  const filter = { patientId: req.user._id };

  const statusFilter = parseStatusFilter(req.query.status);
  if (statusFilter) {
    filter.status = statusFilter;
  }

  if (req.query.date) {
    const dateInfo = parseAppointmentDate(req.query.date);
    if (!dateInfo) {
      return next(new ErrorResponse('Invalid date filter. Expected YYYY-MM-DD.', 400));
    }
    filter.appointmentDate = { $gte: dateInfo.dayStart, $lte: dateInfo.dayEnd };
  }

  const [appointments, total] = await Promise.all([
    Appointment.find(filter)
      .populate(DOCTOR_POPULATE)
      .sort({ appointmentDate: -1, startTime: 1, createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Appointment.countDocuments(filter),
  ]);

  return res.status(200).json({
    success: true,
    data: appointments,
    pagination: formatPagination(total, page, limit),
  });
});

/**
 * @desc    List all appointments with filters and pagination
 * @route   GET /api/appointments
 * @access  Private (admin, receptionist)
 */
const getAllAppointments = asyncHandler(async (req, res, next) => {
  const { page, limit, skip } = getPagination(req.query, 10, 100);
  const { doctorId, patientId, date, status, appointmentType } = req.query;
  const filter = {};

  if (doctorId) {
    if (!mongoose.Types.ObjectId.isValid(doctorId)) {
      return next(new ErrorResponse('Invalid doctorId filter', 400));
    }
    filter.doctorId = doctorId;
  }

  if (patientId) {
    if (!mongoose.Types.ObjectId.isValid(patientId)) {
      return next(new ErrorResponse('Invalid patientId filter', 400));
    }
    filter.patientId = patientId;
  }

  if (date) {
    const dateInfo = parseAppointmentDate(date);
    if (!dateInfo) {
      return next(new ErrorResponse('Invalid date filter. Expected YYYY-MM-DD.', 400));
    }
    filter.appointmentDate = { $gte: dateInfo.dayStart, $lte: dateInfo.dayEnd };
  }

  const statusFilter = parseStatusFilter(status);
  if (statusFilter) {
    filter.status = statusFilter;
  }

  if (appointmentType) {
    if (!['scheduled', 'walk-in'].includes(appointmentType)) {
      return next(
        new ErrorResponse("Invalid appointmentType filter. Must be 'scheduled' or 'walk-in'", 400)
      );
    }
    filter.appointmentType = appointmentType;
  }

  const [appointments, total] = await Promise.all([
    Appointment.find(filter)
      .populate(PATIENT_POPULATE)
      .populate(DOCTOR_POPULATE)
      .sort({ appointmentDate: -1, startTime: 1, createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Appointment.countDocuments(filter),
  ]);

  return res.status(200).json({
    success: true,
    data: appointments,
    pagination: formatPagination(total, page, limit),
  });
});

/**
 * @desc    Get authenticated doctor's own appointments for a given date (defaults to today)
 * @route   GET /api/appointments/doctor
 * @access  Private (doctor)
 */
const getDoctorAppointments = asyncHandler(async (req, res, next) => {
  const doctor = await Doctor.findOne({ userId: req.user._id });
  if (!doctor) {
    return next(
      new ErrorResponse('Doctor profile not found for the authenticated user', 404)
    );
  }

  const dateInput = req.query.date || getClinicDate();
  const dateInfo = parseAppointmentDate(dateInput);
  if (!dateInfo) {
    return next(new ErrorResponse('Invalid date parameter. Expected YYYY-MM-DD.', 400));
  }

  const filter = {
    doctorId: doctor._id,
    appointmentDate: { $gte: dateInfo.dayStart, $lte: dateInfo.dayEnd },
  };

  const statusFilter = parseStatusFilter(req.query.status);
  if (statusFilter) {
    filter.status = statusFilter;
  }

  const appointments = await Appointment.find(filter)
    .populate(PATIENT_POPULATE)
    .sort({ startTime: 1, tokenNumber: 1, createdAt: 1 });

  return res.status(200).json({
    success: true,
    date: dateInfo.dateStr,
    count: appointments.length,
    data: appointments,
  });
});

/**
 * @desc    Get all appointments for today with status breakdown
 * @route   GET /api/appointments/today
 * @access  Private (admin, doctor, receptionist)
 */
const getTodayAppointments = asyncHandler(async (req, res, next) => {
  const todayStr = getClinicDate();
  const dateInfo = parseAppointmentDate(todayStr);

  const filter = {
    appointmentDate: { $gte: dateInfo.dayStart, $lte: dateInfo.dayEnd },
  };

  if (req.query.doctorId) {
    if (!mongoose.Types.ObjectId.isValid(req.query.doctorId)) {
      return next(new ErrorResponse('Invalid doctorId filter', 400));
    }
    filter.doctorId = req.query.doctorId;
  }

  const appointments = await Appointment.find(filter)
    .populate(PATIENT_POPULATE)
    .populate(DOCTOR_POPULATE)
    .sort({ startTime: 1, tokenNumber: 1, createdAt: 1 });

  const statusBreakdown = {
    total: appointments.length,
    pending: 0,
    confirmed: 0,
    'checked-in': 0,
    'in-queue': 0,
    'in-progress': 0,
    completed: 0,
    cancelled: 0,
    'no-show': 0,
  };

  for (const appt of appointments) {
    if (Object.prototype.hasOwnProperty.call(statusBreakdown, appt.status)) {
      statusBreakdown[appt.status] += 1;
    }
  }

  return res.status(200).json({
    success: true,
    date: todayStr,
    count: appointments.length,
    statusBreakdown,
    data: appointments,
  });
});

/**
 * @desc    Get a single appointment by ID (patient owner or staff)
 * @route   GET /api/appointments/:id
 * @access  Private
 */
const getAppointmentById = asyncHandler(async (req, res, next) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return next(new ErrorResponse('Invalid appointment ID', 400));
  }

  const appointment = await Appointment.findById(id)
    .populate({
      path: 'patientId',
      select: 'name email phone profileImage dateOfBirth gender bloodGroup address',
    })
    .populate(DOCTOR_POPULATE)
    .populate({
      path: 'rescheduledFrom',
      select: 'referenceNumber appointmentDate startTime endTime status',
    });

  if (!appointment) {
    return next(new ErrorResponse('Appointment not found', 404));
  }

  const isStaff = STAFF_ROLES.includes(req.user.role);
  const patientOwnerId = appointment.patientId?._id || appointment.patientId;
  const isOwner = Boolean(patientOwnerId) && String(patientOwnerId) === String(req.user._id);

  if (!isStaff && !isOwner) {
    return next(new ErrorResponse('You are not authorized to view this appointment', 403));
  }

  return res.status(200).json({
    success: true,
    data: appointment,
  });
});

/**
 * @desc    Cancel an appointment and update any active queue entry
 * @route   PATCH /api/appointments/:id/cancel
 * @access  Private (patient owner, admin, receptionist)
 */
const cancelAppointment = asyncHandler(async (req, res, next) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return next(new ErrorResponse('Invalid appointment ID', 400));
  }

  const appointment = await Appointment.findById(id);
  if (!appointment) {
    return next(new ErrorResponse('Appointment not found', 404));
  }

  const isAdminOrReceptionist = ['admin', 'receptionist'].includes(req.user.role);
  const isPatientOwner =
    req.user.role === 'patient' &&
    String(appointment.patientId) === String(req.user._id);

  if (!isAdminOrReceptionist && !isPatientOwner) {
    return next(
      new ErrorResponse('You are not authorized to cancel this appointment', 403)
    );
  }

  if (appointment.status === 'cancelled') {
    return next(new ErrorResponse('Appointment is already cancelled', 400));
  }

  if (!CANCELLABLE_STATUSES.includes(appointment.status)) {
    return next(
      new ErrorResponse(
        `Cannot cancel an appointment with status '${appointment.status}'`,
        400
      )
    );
  }

  const { cancellationReason, reason } = req.body || {};
  const rawReason = cancellationReason !== undefined ? cancellationReason : reason;
  const trimmedReason = rawReason !== undefined && rawReason !== null ? String(rawReason).trim() : '';

  appointment.status = 'cancelled';
  appointment.cancellationReason =
    trimmedReason ||
    (req.user.role === 'patient' ? 'Cancelled by patient' : 'Cancelled by staff');

  await appointment.save();

  await cancelQueueEntriesForAppointment(appointment._id, req, appointment.doctorId);

  const populatedAppointment = await Appointment.findById(appointment._id)
    .populate(PATIENT_POPULATE)
    .populate(DOCTOR_POPULATE);

  emitSocketEvent(req, `user:${appointment.patientId}`, 'appointment:cancelled', {
    appointment: populatedAppointment,
  });

  return res.status(200).json({
    success: true,
    message: 'Appointment cancelled successfully',
    data: populatedAppointment,
  });
});

/**
 * @desc    Reschedule an appointment to a new date and time slot
 * @route   PATCH /api/appointments/:id/reschedule
 * @access  Private (patient owner, receptionist)
 */
const rescheduleAppointment = asyncHandler(async (req, res, next) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return next(new ErrorResponse('Invalid appointment ID', 400));
  }

  const oldAppointment = await Appointment.findById(id);
  if (!oldAppointment) {
    return next(new ErrorResponse('Appointment not found', 404));
  }

  const isReceptionist = req.user.role === 'receptionist';
  const isPatientOwner =
    req.user.role === 'patient' &&
    String(oldAppointment.patientId) === String(req.user._id);

  if (!isReceptionist && !isPatientOwner) {
    return next(
      new ErrorResponse('You are not authorized to reschedule this appointment', 403)
    );
  }

  if (!CANCELLABLE_STATUSES.includes(oldAppointment.status)) {
    return next(
      new ErrorResponse(
        `Cannot reschedule an appointment with status '${oldAppointment.status}'`,
        400
      )
    );
  }

  const body = req.body || {};
  const newDateInput = body.appointmentDate || body.newDate;
  const newStartInput = body.startTime || body.newStartTime;
  const newEndInput = body.endTime || body.newEndTime;

  if (!newDateInput || !newStartInput) {
    return next(
      new ErrorResponse('New appointmentDate and startTime are required to reschedule', 400)
    );
  }

  const doctor = await Doctor.findById(oldAppointment.doctorId).populate(
    'userId',
    'name email isActive'
  );
  if (!doctor) {
    return next(new ErrorResponse('Doctor associated with this appointment was not found', 404));
  }
  if (!doctor.isActive || (doctor.userId && doctor.userId.isActive === false)) {
    return next(
      new ErrorResponse('Doctor is currently inactive and cannot accept rescheduled appointments', 400)
    );
  }

  const newSlotInfo = validateAndNormalizeSlot({
    appointmentDate: newDateInput,
    startTime: newStartInput,
    endTime: newEndInput,
    appointmentType: 'scheduled',
    doctorDuration: doctor.appointmentDuration,
  });

  const oldDateInfo = parseAppointmentDate(oldAppointment.appointmentDate);
  const sameDateAndStart =
    oldDateInfo &&
    oldDateInfo.dateStr === newSlotInfo.dateStr &&
    oldAppointment.startTime === newSlotInfo.startTime;

  if (sameDateAndStart && (!oldAppointment.endTime || oldAppointment.endTime === newSlotInfo.endTime)) {
    return next(
      new ErrorResponse(
        'New appointment date and time must be different from the current appointment',
        400
      )
    );
  }

  // Validate schedule and check conflicts excluding the old appointment being replaced
  await ensureDoctorAvailableForSlot({
    doctor,
    dateInfo: newSlotInfo,
    startMin: newSlotInfo.startMin,
    endMin: newSlotInfo.endMin,
    appointmentType: 'scheduled',
    excludeAppointmentId: oldAppointment._id,
  });

  await checkSlotConflicts({
    doctor,
    patientId: oldAppointment.patientId,
    dateInfo: newSlotInfo,
    startMin: newSlotInfo.startMin,
    endMin: newSlotInfo.endMin,
    appointmentType: 'scheduled',
    excludeAppointmentId: oldAppointment._id,
  });

  const cancelReason =
    (body.cancellationReason && String(body.cancellationReason).trim()) ||
    (body.rescheduleReason && String(body.rescheduleReason).trim()) ||
    'Rescheduled to a new date/time';

  const newReason =
    body.reason !== undefined && body.reason !== null
      ? String(body.reason).trim()
      : oldAppointment.reason;
  const newNotes =
    body.notes !== undefined && body.notes !== null
      ? String(body.notes).trim()
      : oldAppointment.notes;

  const referenceNumber = await generateUniqueAppointmentRef();
  const previousStatus = oldAppointment.status;
  const previousCancellationReason = oldAppointment.cancellationReason;

  // If moving within the exact same (date, startTime) with a different endTime,
  // cancel old first so partial unique index allows creating the replacement, rolling back on failure.
  let cancelledOldFirst = false;
  if (sameDateAndStart) {
    oldAppointment.status = 'cancelled';
    oldAppointment.cancellationReason = cancelReason;
    await oldAppointment.save();
    cancelledOldFirst = true;
  }

  let newAppointment;
  try {
    newAppointment = await createAppointmentSafely({
      patientId: oldAppointment.patientId,
      doctorId: oldAppointment.doctorId,
      appointmentDate: newSlotInfo.date,
      startTime: newSlotInfo.startTime,
      endTime: newSlotInfo.endTime,
      status: 'confirmed',
      appointmentType: 'scheduled',
      reason: newReason,
      notes: newNotes,
      rescheduledFrom: oldAppointment._id,
      paymentStatus: oldAppointment.paymentStatus,
      referenceNumber,
    });
  } catch (err) {
    if (cancelledOldFirst) {
      oldAppointment.status = previousStatus;
      oldAppointment.cancellationReason = previousCancellationReason;
      await oldAppointment.save();
    }
    throw err;
  }

  if (!cancelledOldFirst) {
    oldAppointment.status = 'cancelled';
    oldAppointment.cancellationReason = cancelReason;
    await oldAppointment.save();
  }

  await cancelQueueEntriesForAppointment(oldAppointment._id, req, oldAppointment.doctorId);

  const populatedNewAppointment = await Appointment.findById(newAppointment._id)
    .populate(PATIENT_POPULATE)
    .populate(DOCTOR_POPULATE)
    .populate({
      path: 'rescheduledFrom',
      select: 'referenceNumber appointmentDate startTime endTime status cancellationReason',
    });

  emitSocketEvent(req, `user:${oldAppointment.patientId}`, 'appointment:rescheduled', {
    appointment: populatedNewAppointment,
    previousAppointmentId: oldAppointment._id,
  });

  return res.status(200).json({
    success: true,
    message: 'Appointment rescheduled successfully',
    data: populatedNewAppointment,
    previousAppointmentId: oldAppointment._id,
  });
});

/**
 * @desc    Mark an appointment as no-show and update queue entry if present
 * @route   PATCH /api/appointments/:id/no-show
 * @access  Private (receptionist, admin)
 */
const markNoShow = asyncHandler(async (req, res, next) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return next(new ErrorResponse('Invalid appointment ID', 400));
  }

  const appointment = await Appointment.findById(id);
  if (!appointment) {
    return next(new ErrorResponse('Appointment not found', 404));
  }

  if (appointment.status === 'no-show') {
    return next(new ErrorResponse('Appointment is already marked as no-show', 400));
  }

  if (!CANCELLABLE_STATUSES.includes(appointment.status)) {
    return next(
      new ErrorResponse(
        `Cannot mark an appointment with status '${appointment.status}' as no-show`,
        400
      )
    );
  }

  appointment.status = 'no-show';
  await appointment.save();

  await cancelQueueEntriesForAppointment(appointment._id, req, appointment.doctorId);

  const populatedAppointment = await Appointment.findById(appointment._id)
    .populate(PATIENT_POPULATE)
    .populate(DOCTOR_POPULATE);

  emitSocketEvent(req, `user:${appointment.patientId}`, 'appointment:no-show', {
    appointment: populatedAppointment,
  });

  return res.status(200).json({
    success: true,
    message: 'Appointment marked as no-show',
    data: populatedAppointment,
  });
});

module.exports = {
  bookAppointment,
  getMyAppointments,
  getAllAppointments,
  getDoctorAppointments,
  getTodayAppointments,
  getAppointmentById,
  cancelAppointment,
  rescheduleAppointment,
  markNoShow,
};
