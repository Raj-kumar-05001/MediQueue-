const mongoose = require('mongoose');
const { Queue, QueueEntry, Appointment, Doctor } = require('../models');
const { ErrorResponse } = require('../middleware/errorHandler');
const { asyncHandler, getClinicDate, formatDate } = require('../utils/helpers');
const { createNotification } = require('./notificationController');
const {
  SOCKET_EVENTS,
  emitToQueue,
  emitToUser,
  emitToDashboard,
} = require('../sockets');

/**
 * Compare two MongoDB ObjectIds or string identifiers safely.
 */
function idsEqual(a, b) {
  if (!a || !b) return false;
  const idA = a._id ? String(a._id) : String(a);
  const idB = b._id ? String(b._id) : String(b);
  return idA === idB;
}

/**
 * Validate that an incoming identifier is a valid MongoDB ObjectId.
 */
function assertValidObjectId(id, label = 'ID') {
  if (!id || !mongoose.Types.ObjectId.isValid(id)) {
    throw new ErrorResponse(`Invalid ${label}`, 400);
  }
}

/**
 * Convert an Appointment.appointmentDate value into YYYY-MM-DD in clinic time.
 * Exact UTC midnight values (created from "YYYY-MM-DD" strings) preserve their
 * calendar date across negative-offset timezones.
 */
function getAppointmentDateString(dateValue) {
  if (!dateValue) return null;

  if (typeof dateValue === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateValue.trim())) {
    return dateValue.trim();
  }

  const parsed = dateValue instanceof Date ? dateValue : new Date(dateValue);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }

  const isExactUtcMidnight =
    parsed.getUTCHours() === 0 &&
    parsed.getUTCMinutes() === 0 &&
    parsed.getUTCSeconds() === 0 &&
    parsed.getUTCMilliseconds() === 0;

  if (isExactUtcMidnight) {
    return parsed.toISOString().slice(0, 10);
  }

  const tz = process.env.CLINIC_TIMEZONE;
  if (tz) {
    try {
      return new Intl.DateTimeFormat('en-CA', {
        timeZone: tz,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(parsed);
    } catch (err) {
      // Fallback to local formatDate if CLINIC_TIMEZONE is invalid
    }
  }

  return formatDate(parsed);
}

/**
 * Fetch a Doctor document or throw a 404 ErrorResponse.
 */
async function findDoctorOrFail(doctorId, populateUser = false) {
  assertValidObjectId(doctorId, 'doctor ID');

  let query = Doctor.findById(doctorId);
  if (populateUser) {
    query = query.populate('userId', 'name profileImage');
  }

  const doctor = await query;
  if (!doctor) {
    throw new ErrorResponse('Doctor not found', 404);
  }

  return doctor;
}

/**
 * Ensure a logged-in doctor can only manage their own queue.
 */
async function verifyDoctorAccess(req, targetDoctorId) {
  if (!req.user || req.user.role !== 'doctor') {
    return;
  }

  const doctorProfile = await Doctor.findOne({ userId: req.user._id });
  if (!doctorProfile) {
    throw new ErrorResponse('Doctor profile not found for your account', 403);
  }

  if (!idsEqual(doctorProfile._id, targetDoctorId)) {
    throw new ErrorResponse(
      'You are not authorized to manage another doctor\'s queue',
      403
    );
  }
}

/**
 * Find today's Queue for a doctor or upsert a new open queue document.
 */
async function findOrCreateQueueForToday(doctorId, queueDate) {
  try {
    return await Queue.findOneAndUpdate(
      { doctorId, queueDate },
      {
        $setOnInsert: {
          doctorId,
          queueDate,
          lastToken: 0,
          status: 'open',
          currentEntryId: null,
        },
      },
      { upsert: true, new: true, runValidators: true }
    );
  } catch (err) {
    // Recover cleanly if two initial requests race on the unique (doctorId, queueDate) index
    if (err.code === 11000) {
      return Queue.findOne({ doctorId, queueDate });
    }
    throw err;
  }
}

/**
 * Aggregate counts and active token metadata from sorted queue entries.
 */
function computeQueueStats(entries, queue = null) {
  let totalWaiting = 0;
  let totalCalled = 0;
  let totalInProgress = 0;
  let totalCompleted = 0;
  let totalSkipped = 0;
  let totalCancelled = 0;
  let inProgressEntry = null;
  let calledEntry = null;

  for (const entry of entries) {
    switch (entry.status) {
      case 'waiting':
        totalWaiting += 1;
        break;
      case 'called':
        totalCalled += 1;
        if (!calledEntry) calledEntry = entry;
        break;
      case 'in-progress':
        totalInProgress += 1;
        if (!inProgressEntry) inProgressEntry = entry;
        break;
      case 'completed':
        totalCompleted += 1;
        break;
      case 'skipped':
        totalSkipped += 1;
        break;
      case 'cancelled':
        totalCancelled += 1;
        break;
      default:
        break;
    }
  }

  const currentEntry = inProgressEntry || calledEntry || null;
  const currentToken = currentEntry ? currentEntry.tokenNumber : null;

  return {
    totalEntries: entries.length,
    totalWaiting,
    totalCalled,
    totalInProgress,
    totalCompleted,
    totalSkipped,
    totalCancelled,
    currentToken,
    currentEntry,
    lastToken: queue ? queue.lastToken : 0,
    queueStatus: queue ? queue.status : 'not-started',
  };
}

/**
 * Compute a patient's waiting position, ahead count, and estimated wait (minutes).
 */
function computeEntryWaitMetrics(entry, allEntries, avgDuration = 15) {
  const duration =
    Number.isFinite(Number(avgDuration)) && Number(avgDuration) > 0
      ? Number(avgDuration)
      : 15;

  if (!entry) {
    return { position: null, totalAhead: 0, estimatedWait: null };
  }

  if (entry.status === 'called' || entry.status === 'in-progress') {
    return {
      position: 0,
      totalAhead: 0,
      estimatedWait: 0,
    };
  }

  if (entry.status !== 'waiting') {
    return {
      position: null,
      totalAhead: 0,
      estimatedWait: 0,
    };
  }

  const waitingAhead = allEntries.filter(
    (item) => item.status === 'waiting' && item.tokenNumber < entry.tokenNumber
  ).length;

  const activeEntry = allEntries.find(
    (item) =>
      (item.status === 'in-progress' || item.status === 'called') &&
      !idsEqual(item._id, entry._id)
  );

  let currentRemainingWait = 0;
  if (activeEntry) {
    if (activeEntry.status === 'in-progress' && activeEntry.startedAt) {
      const elapsedMinutes = Math.floor(
        (Date.now() - new Date(activeEntry.startedAt).getTime()) / 60000
      );
      currentRemainingWait = Math.max(1, duration - Math.max(0, elapsedMinutes));
    } else {
      currentRemainingWait = duration;
    }
  }

  return {
    position: waitingAhead + 1,
    totalAhead: waitingAhead,
    estimatedWait: currentRemainingWait + waitingAhead * duration,
  };
}

/**
 * Emit real-time queue snapshot, dashboard summaries, and patient position updates.
 */
async function emitQueueUpdated(
  req,
  queue,
  action,
  triggerEntry = null,
  avgDuration = null
) {
  const io = req.app?.get('io');
  if (!io || !queue) return;

  const [entries, doctorDoc] = await Promise.all([
    QueueEntry.find({ queueId: queue._id })
      .sort({ tokenNumber: 1 })
      .populate('patientId', 'name')
      .populate('appointmentId', 'startTime endTime appointmentType status'),
    avgDuration
      ? null
      : Doctor.findById(queue.doctorId).select('appointmentDuration').lean(),
  ]);

  const resolvedDuration = avgDuration || doctorDoc?.appointmentDuration || 15;

  const stats = computeQueueStats(entries, queue);
  const doctorIdStr = String(queue.doctorId);
  const queueIdStr = String(queue._id);

  const payload = {
    action,
    doctorId: doctorIdStr,
    queueId: queueIdStr,
    queueDate: queue.queueDate,
    queueStatus: queue.status,
    lastToken: queue.lastToken,
    currentEntryId: queue.currentEntryId ? String(queue.currentEntryId) : null,
    entryId: triggerEntry ? String(triggerEntry._id) : null,
    tokenNumber: triggerEntry ? triggerEntry.tokenNumber : null,
    stats,
    entries,
    updatedAt: new Date().toISOString(),
  };

  emitToQueue(io, doctorIdStr, SOCKET_EVENTS.QUEUE_UPDATED, payload);

  for (const role of ['admin', 'receptionist', 'doctor']) {
    emitToDashboard(io, role, SOCKET_EVENTS.QUEUE_UPDATED, {
      action,
      doctorId: doctorIdStr,
      queueId: queueIdStr,
      queueDate: queue.queueDate,
      queueStatus: queue.status,
      stats,
      updatedAt: payload.updatedAt,
    });
  }

  for (const item of entries) {
    if (item.status !== 'waiting') continue;
    const patientUserId = item.patientId?._id || item.patientId;
    if (!patientUserId) continue;

    const metrics = computeEntryWaitMetrics(item, entries, resolvedDuration);
    emitToUser(io, patientUserId, SOCKET_EVENTS.QUEUE_POSITION_UPDATE, {
      doctorId: doctorIdStr,
      queueId: queueIdStr,
      queueDate: queue.queueDate,
      tokenNumber: item.tokenNumber,
      status: item.status,
      currentToken: stats.currentToken,
      ...metrics,
    });
  }
}

/**
 * @desc    Check in a confirmed today's appointment and atomically issue a token
 * @route   POST /api/queue/check-in/:appointmentId
 * @access  Private (receptionist, admin)
 */
const checkInPatient = asyncHandler(async (req, res, next) => {
  const { appointmentId } = req.params;
  assertValidObjectId(appointmentId, 'appointment ID');

  const appointment = await Appointment.findById(appointmentId);
  if (!appointment) {
    return next(new ErrorResponse('Appointment not found', 404));
  }

  if (appointment.status === 'in-queue') {
    return next(
      new ErrorResponse('Patient is already checked into the queue for this appointment', 409)
    );
  }

  if (appointment.status !== 'confirmed') {
    return next(
      new ErrorResponse(
        `Only confirmed appointments can be checked in. Current status: '${appointment.status}'`,
        400
      )
    );
  }

  const today = getClinicDate();
  const appointmentDateStr = getAppointmentDateString(appointment.appointmentDate);

  if (appointmentDateStr !== today) {
    return next(
      new ErrorResponse(
        `Only appointments scheduled for today (${today}) can be checked in. Appointment date is ${appointmentDateStr || 'invalid'}.`,
        400
      )
    );
  }

  const doctor = await findDoctorOrFail(appointment.doctorId);
  if (!doctor.isActive) {
    return next(
      new ErrorResponse(
        'This doctor is currently inactive and cannot accept queue check-ins',
        400
      )
    );
  }

  const existingEntry = await QueueEntry.findOne({
    appointmentId: appointment._id,
    status: { $ne: 'cancelled' },
  });
  if (existingEntry) {
    return next(
      new ErrorResponse(
        `A queue entry already exists for this appointment (Token #${existingEntry.tokenNumber})`,
        409
      )
    );
  }

  const queue = await findOrCreateQueueForToday(appointment.doctorId, today);
  if (!queue) {
    return next(new ErrorResponse('Unable to initialize today\'s queue', 500));
  }

  if (queue.status === 'closed') {
    return next(
      new ErrorResponse(
        'Today\'s queue for this doctor is closed and no longer accepting check-ins',
        400
      )
    );
  }

  // Atomically claim the appointment before generating a token to prevent double check-ins
  const claimedAppointment = await Appointment.findOneAndUpdate(
    { _id: appointment._id, status: 'confirmed' },
    { $set: { status: 'in-queue' } },
    { new: true }
  );

  if (!claimedAppointment) {
    return next(
      new ErrorResponse('Appointment was already checked in or is no longer confirmed', 409)
    );
  }

  // Atomic token generation using $inc on lastToken for concurrency safety
  const updatedQueue = await Queue.findOneAndUpdate(
    { _id: queue._id, status: 'open' },
    { $inc: { lastToken: 1 } },
    { new: true }
  );

  if (!updatedQueue) {
    await Appointment.findByIdAndUpdate(appointment._id, {
      $set: { status: 'confirmed' },
    }).catch(() => {});

    return next(
      new ErrorResponse(
        'Today\'s queue for this doctor is closed and no longer accepting check-ins',
        400
      )
    );
  }

  const tokenNumber = updatedQueue.lastToken;
  let queueEntry;
  let updatedAppointment;

  try {
    queueEntry = await QueueEntry.create({
      queueId: updatedQueue._id,
      appointmentId: appointment._id,
      patientId: appointment.patientId,
      doctorId: appointment.doctorId,
      tokenNumber,
      status: 'waiting',
      checkedInAt: new Date(),
    });

    updatedAppointment = await Appointment.findByIdAndUpdate(
      appointment._id,
      { $set: { tokenNumber } },
      { new: true }
    );
  } catch (err) {
    if (queueEntry && queueEntry._id) {
      await QueueEntry.findByIdAndDelete(queueEntry._id).catch(() => {});
    }

    await Appointment.findByIdAndUpdate(appointment._id, {
      $set: { status: 'confirmed' },
      $unset: { tokenNumber: 1 },
    }).catch(() => {});

    return next(err);
  }

  const populatedEntry = await QueueEntry.findById(queueEntry._id)
    .populate('patientId', 'name phone email profileImage')
    .populate('appointmentId', 'startTime endTime appointmentType reason status tokenNumber');

  const queueEntries = await QueueEntry.find({ queueId: updatedQueue._id })
    .select('_id tokenNumber status startedAt')
    .sort({ tokenNumber: 1 });

  const { position, totalAhead, estimatedWait } = computeEntryWaitMetrics(
    queueEntry,
    queueEntries,
    doctor.appointmentDuration
  );

  const io = req.app?.get('io');
  if (io) {
    emitToQueue(io, appointment.doctorId, SOCKET_EVENTS.QUEUE_NEW_CHECK_IN, {
      doctorId: String(appointment.doctorId),
      queueId: String(updatedQueue._id),
      queueDate: today,
      tokenNumber,
      position,
      entry: populatedEntry,
    });
  }

  await emitQueueUpdated(
    req,
    updatedQueue,
    'checked-in',
    queueEntry,
    doctor.appointmentDuration
  );

  return res.status(201).json({
    success: true,
    message: `Patient checked in successfully with token #${tokenNumber}`,
    data: {
      tokenNumber,
      position,
      queuePosition: position,
      totalAhead,
      estimatedWait,
      queueId: updatedQueue._id,
      queueDate: today,
      queueEntry: populatedEntry,
      appointment: updatedAppointment,
    },
  });
});

/**
 * @desc    Get today's queue for a doctor sorted by tokenNumber with stats
 * @route   GET /api/queue/doctor/:doctorId
 * @access  Protected (any authenticated user; returns yourPosition for patients)
 */
const getDoctorQueue = asyncHandler(async (req, res) => {
  const { doctorId } = req.params;
  const doctor = await findDoctorOrFail(doctorId, true);
  const today = getClinicDate();

  const queue = await Queue.findOne({ doctorId: doctor._id, queueDate: today });

  const doctorInfo = {
    _id: doctor._id,
    name: doctor.userId?.name || null,
    profileImage: doctor.userId?.profileImage || '',
    specialization: doctor.specialization,
    appointmentDuration: doctor.appointmentDuration,
  };

  if (!queue) {
    return res.status(200).json({
      success: true,
      message: 'No queue active for this doctor today',
      data: {
        queue: null,
        queueDate: today,
        doctor: doctorInfo,
        entries: [],
        stats: {
          totalEntries: 0,
          totalWaiting: 0,
          totalCalled: 0,
          totalInProgress: 0,
          totalCompleted: 0,
          totalSkipped: 0,
          totalCancelled: 0,
          currentToken: null,
          currentEntry: null,
          lastToken: 0,
          queueStatus: 'not-started',
          yourPosition: null,
          yourToken: null,
          estimatedWait: null,
        },
      },
    });
  }

  const isStaff =
    req.user && ['admin', 'doctor', 'receptionist'].includes(req.user.role);
  const patientSelect = isStaff ? 'name phone email profileImage' : 'name';

  const allEntries = await QueueEntry.find({ queueId: queue._id })
    .sort({ tokenNumber: 1 })
    .populate('patientId', patientSelect)
    .populate('appointmentId', 'startTime endTime appointmentType reason status');

  const stats = computeQueueStats(allEntries, queue);

  let yourPosition = null;
  let yourToken = null;
  let estimatedWait = null;

  if (req.user && req.user.role === 'patient') {
    const myEntries = allEntries.filter(
      (entry) => entry.patientId && idsEqual(entry.patientId, req.user._id)
    );

    const activeStatuses = ['in-progress', 'called', 'waiting'];
    const myEntry =
      myEntries.find((entry) => activeStatuses.includes(entry.status)) ||
      myEntries[myEntries.length - 1] ||
      null;

    if (myEntry) {
      yourToken = myEntry.tokenNumber;
      const metrics = computeEntryWaitMetrics(
        myEntry,
        allEntries,
        doctor.appointmentDuration
      );
      yourPosition = metrics.position;
      estimatedWait = metrics.estimatedWait;
    }
  }

  const statusFilter = req.query?.status;
  const entries = statusFilter
    ? allEntries.filter((entry) => entry.status === statusFilter)
    : allEntries;

  return res.status(200).json({
    success: true,
    message: 'Doctor queue retrieved successfully',
    data: {
      queue,
      queueDate: today,
      doctor: doctorInfo,
      entries,
      stats: {
        ...stats,
        yourPosition,
        yourToken,
        estimatedWait,
      },
    },
  });
});

/**
 * @desc    Call the next waiting patient (lowest tokenNumber) in today's queue
 * @route   POST /api/queue/doctor/:doctorId/next
 * @access  Private (doctor, receptionist)
 */
const callNextPatient = asyncHandler(async (req, res, next) => {
  const { doctorId } = req.params;
  const doctor = await findDoctorOrFail(doctorId, true);
  await verifyDoctorAccess(req, doctor._id);

  const today = getClinicDate();
  const queue = await Queue.findOne({ doctorId: doctor._id, queueDate: today });

  if (!queue) {
    return next(new ErrorResponse('No queue found for this doctor today', 404));
  }

  if (queue.status === 'closed') {
    return next(
      new ErrorResponse('Today\'s queue is closed and cannot call new patients', 400)
    );
  }

  // Ensure no patient is currently in consultation
  const inProgressEntry = await QueueEntry.findOne({
    queueId: queue._id,
    status: 'in-progress',
  }).populate('patientId', 'name');

  if (inProgressEntry) {
    return next(
      new ErrorResponse(
        `Token #${inProgressEntry.tokenNumber} (${inProgressEntry.patientId?.name || 'Patient'}) is currently in-progress. Complete their consultation before calling the next patient.`,
        409
      )
    );
  }

  // Atomically claim the lowest-token waiting entry
  const calledAt = new Date();
  const calledEntry = await QueueEntry.findOneAndUpdate(
    { queueId: queue._id, status: 'waiting' },
    { $set: { status: 'called', calledAt } },
    { sort: { tokenNumber: 1 }, new: true }
  )
    .populate('patientId', 'name phone email profileImage')
    .populate('appointmentId', 'startTime endTime appointmentType reason status');

  if (!calledEntry) {
    return next(new ErrorResponse('No waiting patients in the queue', 404));
  }

  queue.currentEntryId = calledEntry._id;
  await queue.save();

  const patientUserId = calledEntry.patientId?._id || calledEntry.patientId;
  const calledPayload = {
    doctorId: String(doctor._id),
    doctorName: doctor.userId?.name || null,
    queueId: String(queue._id),
    queueDate: queue.queueDate,
    entryId: String(calledEntry._id),
    tokenNumber: calledEntry.tokenNumber,
    calledAt: calledEntry.calledAt,
    patient: {
      _id: String(patientUserId),
      name: calledEntry.patientId?.name || 'Patient',
    },
    entry: calledEntry,
  };

  const io = req.app?.get('io');
  if (io) {
    emitToQueue(io, doctor._id, SOCKET_EVENTS.QUEUE_PATIENT_CALLED, calledPayload);
    if (patientUserId) {
      emitToUser(io, patientUserId, SOCKET_EVENTS.QUEUE_PATIENT_CALLED, calledPayload);
    }
  }

  if (patientUserId) {
    const doctorLabel = doctor.userId?.name ? `Dr. ${doctor.userId.name}` : 'your doctor';
    await createNotification(
      {
        userId: patientUserId,
        title: `Your Turn! Token #${calledEntry.tokenNumber}`,
        message: `You have been called for your consultation with ${doctorLabel}. Please proceed to the consultation room.`,
        type: 'queue',
        relatedId: calledEntry._id,
        relatedModel: 'QueueEntry',
      },
      io
    ).catch((err) => {
      console.warn('Failed to send queue call notification:', err.message);
    });
  }

  await emitQueueUpdated(
    req,
    queue,
    'patient-called',
    calledEntry,
    doctor.appointmentDuration
  );

  return res.status(200).json({
    success: true,
    message: `Called token #${calledEntry.tokenNumber} (${calledEntry.patientId?.name || 'Patient'})`,
    data: {
      tokenNumber: calledEntry.tokenNumber,
      calledAt: calledEntry.calledAt,
      patient: calledEntry.patientId,
      queueEntry: calledEntry,
      queue,
    },
  });
});

/**
 * @desc    Start consultation for a called (or waiting) queue entry
 * @route   PATCH /api/queue/entries/:id/start
 * @access  Private (doctor)
 */
const startConsultation = asyncHandler(async (req, res, next) => {
  const { id } = req.params;
  assertValidObjectId(id, 'queue entry ID');

  const entry = await QueueEntry.findById(id);
  if (!entry) {
    return next(new ErrorResponse('Queue entry not found', 404));
  }

  await verifyDoctorAccess(req, entry.doctorId);

  if (entry.status === 'in-progress') {
    return next(new ErrorResponse('Consultation is already in progress', 400));
  }

  if (!['called', 'waiting'].includes(entry.status)) {
    return next(
      new ErrorResponse(
        `Cannot start consultation for a queue entry with status '${entry.status}'`,
        400
      )
    );
  }

  const existingInProgress = await QueueEntry.findOne({
    queueId: entry.queueId,
    status: 'in-progress',
    _id: { $ne: entry._id },
  });

  if (existingInProgress) {
    return next(
      new ErrorResponse(
        `Token #${existingInProgress.tokenNumber} is already in-progress. Complete it before starting another consultation.`,
        409
      )
    );
  }

  const now = new Date();
  const updatedEntry = await QueueEntry.findOneAndUpdate(
    { _id: entry._id, status: { $in: ['called', 'waiting'] } },
    {
      $set: {
        status: 'in-progress',
        startedAt: now,
        calledAt: entry.calledAt || now,
      },
    },
    { new: true }
  )
    .populate('patientId', 'name phone email profileImage')
    .populate('appointmentId', 'startTime endTime appointmentType reason status');

  if (!updatedEntry) {
    return next(
      new ErrorResponse('Queue entry status changed concurrently. Please refresh and retry.', 409)
    );
  }

  const updatedQueue = await Queue.findByIdAndUpdate(
    entry.queueId,
    { $set: { currentEntryId: updatedEntry._id } },
    { new: true }
  );

  const updatedAppointment = await Appointment.findByIdAndUpdate(
    entry.appointmentId,
    { $set: { status: 'in-progress' } },
    { new: true }
  );

  await emitQueueUpdated(req, updatedQueue, 'consultation-started', updatedEntry);

  return res.status(200).json({
    success: true,
    message: `Consultation started for token #${updatedEntry.tokenNumber}`,
    data: {
      queueEntry: updatedEntry,
      appointment: updatedAppointment,
    },
  });
});

/**
 * @desc    Complete an in-progress consultation, save optional notes, and preview next waiting patient
 * @route   PATCH /api/queue/entries/:id/complete
 * @access  Private (doctor)
 */
const completeConsultation = asyncHandler(async (req, res, next) => {
  const { id } = req.params;
  assertValidObjectId(id, 'queue entry ID');

  const entry = await QueueEntry.findById(id);
  if (!entry) {
    return next(new ErrorResponse('Queue entry not found', 404));
  }

  await verifyDoctorAccess(req, entry.doctorId);

  if (entry.status === 'completed') {
    return next(new ErrorResponse('Consultation is already completed', 400));
  }

  if (entry.status !== 'in-progress') {
    return next(
      new ErrorResponse(
        `Only an in-progress consultation can be completed. Current status: '${entry.status}'`,
        400
      )
    );
  }

  const completedAt = new Date();
  const updatedEntry = await QueueEntry.findOneAndUpdate(
    { _id: entry._id, status: 'in-progress' },
    { $set: { status: 'completed', completedAt } },
    { new: true }
  )
    .populate('patientId', 'name phone email profileImage')
    .populate('appointmentId', 'startTime endTime appointmentType reason status notes');

  if (!updatedEntry) {
    return next(
      new ErrorResponse('Queue entry status changed concurrently. Please refresh and retry.', 409)
    );
  }

  // Clear currentEntryId only if it still points to this completed entry
  let updatedQueue = await Queue.findOneAndUpdate(
    { _id: entry.queueId, currentEntryId: entry._id },
    { $set: { currentEntryId: null } },
    { new: true }
  );

  if (!updatedQueue) {
    updatedQueue = await Queue.findById(entry.queueId);
  }

  const appointmentUpdates = { status: 'completed' };
  if (req.body && typeof req.body.notes === 'string') {
    appointmentUpdates.notes = req.body.notes.trim();
  }

  const updatedAppointment = await Appointment.findByIdAndUpdate(
    entry.appointmentId,
    { $set: appointmentUpdates },
    { new: true, runValidators: true }
  );

  const nextWaitingEntry = await QueueEntry.findOne({
    queueId: entry.queueId,
    status: 'waiting',
  })
    .sort({ tokenNumber: 1 })
    .populate('patientId', 'name phone email profileImage')
    .populate('appointmentId', 'startTime endTime appointmentType reason');

  await emitQueueUpdated(req, updatedQueue, 'consultation-completed', updatedEntry);

  return res.status(200).json({
    success: true,
    message: `Consultation completed for token #${updatedEntry.tokenNumber}`,
    data: {
      queueEntry: updatedEntry,
      appointment: updatedAppointment,
      nextPatient: nextWaitingEntry || null,
    },
  });
});

/**
 * @desc    Mark a waiting or called patient as skipped
 * @route   PATCH /api/queue/entries/:id/skip
 * @access  Private (doctor, receptionist)
 */
const skipPatient = asyncHandler(async (req, res, next) => {
  const { id } = req.params;
  assertValidObjectId(id, 'queue entry ID');

  const entry = await QueueEntry.findById(id);
  if (!entry) {
    return next(new ErrorResponse('Queue entry not found', 404));
  }

  await verifyDoctorAccess(req, entry.doctorId);

  if (entry.status === 'in-progress') {
    return next(
      new ErrorResponse(
        'Cannot skip a patient whose consultation is in-progress. Complete the consultation instead.',
        400
      )
    );
  }

  if (!['waiting', 'called'].includes(entry.status)) {
    return next(
      new ErrorResponse(
        `Cannot skip a queue entry with status '${entry.status}'`,
        400
      )
    );
  }

  const updatedEntry = await QueueEntry.findOneAndUpdate(
    { _id: entry._id, status: { $in: ['waiting', 'called'] } },
    { $set: { status: 'skipped' } },
    { new: true }
  )
    .populate('patientId', 'name phone email profileImage')
    .populate('appointmentId', 'startTime endTime appointmentType reason status');

  if (!updatedEntry) {
    return next(
      new ErrorResponse('Queue entry status changed concurrently. Please refresh and retry.', 409)
    );
  }

  let updatedQueue = await Queue.findOneAndUpdate(
    { _id: entry.queueId, currentEntryId: entry._id },
    { $set: { currentEntryId: null } },
    { new: true }
  );

  if (!updatedQueue) {
    updatedQueue = await Queue.findById(entry.queueId);
  }

  await emitQueueUpdated(req, updatedQueue, 'patient-skipped', updatedEntry);

  return res.status(200).json({
    success: true,
    message: `Token #${updatedEntry.tokenNumber} marked as skipped`,
    data: {
      queueEntry: updatedEntry,
    },
  });
});

/**
 * @desc    Get the authenticated patient's own queue position and estimated wait today
 * @route   GET /api/queue/my-status
 * @access  Private (patient)
 */
const getQueueStatus = asyncHandler(async (req, res, next) => {
  const today = getClinicDate();
  const queueFilter = { queueDate: today };

  if (req.query && req.query.doctorId) {
    assertValidObjectId(req.query.doctorId, 'doctor ID');
    queueFilter.doctorId = req.query.doctorId;
  }

  const todayQueues = await Queue.find(queueFilter);
  if (!todayQueues.length) {
    return next(new ErrorResponse('You do not have a queue entry today', 404));
  }

  const queueIds = todayQueues.map((q) => q._id);
  const myEntries = await QueueEntry.find({
    queueId: { $in: queueIds },
    patientId: req.user._id,
  })
    .sort({ createdAt: -1 })
    .populate({
      path: 'doctorId',
      select: 'specialization appointmentDuration userId',
      populate: { path: 'userId', select: 'name profileImage' },
    })
    .populate('appointmentId', 'startTime endTime appointmentType reason status');

  if (!myEntries.length) {
    return next(new ErrorResponse('You do not have a queue entry today', 404));
  }

  const activePriority = { 'in-progress': 1, called: 2, waiting: 3 };
  const selectedEntry =
    myEntries
      .slice()
      .sort((a, b) => (activePriority[a.status] || 99) - (activePriority[b.status] || 99))[0];

  const queueEntries = await QueueEntry.find({ queueId: selectedEntry.queueId })
    .select('_id tokenNumber status startedAt')
    .sort({ tokenNumber: 1 });

  const selectedQueue = todayQueues.find((q) => idsEqual(q._id, selectedEntry.queueId));
  const stats = computeQueueStats(queueEntries, selectedQueue);

  const avgDuration = selectedEntry.doctorId?.appointmentDuration || 15;
  const { position, totalAhead, estimatedWait } = computeEntryWaitMetrics(
    selectedEntry,
    queueEntries,
    avgDuration
  );

  return res.status(200).json({
    success: true,
    message: 'Queue status retrieved successfully',
    data: {
      tokenNumber: selectedEntry.tokenNumber,
      status: selectedEntry.status,
      position,
      estimatedWait,
      totalAhead,
      currentToken: stats.currentToken,
      queueDate: today,
      queueStatus: selectedQueue ? selectedQueue.status : null,
      doctor: selectedEntry.doctorId
        ? {
            _id: selectedEntry.doctorId._id,
            name: selectedEntry.doctorId.userId?.name || null,
            specialization: selectedEntry.doctorId.specialization,
            appointmentDuration: selectedEntry.doctorId.appointmentDuration,
          }
        : null,
      appointment: selectedEntry.appointmentId,
      queueEntry: selectedEntry,
    },
  });
});

/**
 * @desc    Close today's queue for a doctor so no new check-ins are accepted
 * @route   PATCH /api/queue/doctor/:doctorId/close
 * @access  Private (doctor, admin)
 */
const closeQueue = asyncHandler(async (req, res, next) => {
  const { doctorId } = req.params;
  const doctor = await findDoctorOrFail(doctorId);
  await verifyDoctorAccess(req, doctor._id);

  const today = getClinicDate();
  const existingQueue = await Queue.findOne({ doctorId: doctor._id, queueDate: today });

  if (existingQueue && existingQueue.status === 'closed') {
    return next(new ErrorResponse('Today\'s queue is already closed', 400));
  }

  let closedQueue;
  try {
    closedQueue = await Queue.findOneAndUpdate(
      { doctorId: doctor._id, queueDate: today },
      {
        $set: { status: 'closed' },
        $setOnInsert: {
          doctorId: doctor._id,
          queueDate: today,
          lastToken: 0,
          currentEntryId: null,
        },
      },
      { upsert: true, new: true, runValidators: true }
    );
  } catch (err) {
    if (err.code === 11000) {
      closedQueue = await Queue.findOneAndUpdate(
        { doctorId: doctor._id, queueDate: today },
        { $set: { status: 'closed' } },
        { new: true }
      );
    } else {
      throw err;
    }
  }

  const io = req.app?.get('io');
  if (io && closedQueue) {
    emitToQueue(io, doctor._id, 'queue:closed', {
      doctorId: String(doctor._id),
      queueId: String(closedQueue._id),
      queueDate: today,
      status: 'closed',
      closedAt: new Date().toISOString(),
    });
  }

  await emitQueueUpdated(req, closedQueue, 'closed');

  return res.status(200).json({
    success: true,
    message: 'Queue closed for today',
    data: {
      queue: closedQueue,
      queueDate: today,
    },
  });
});

module.exports = {
  checkInPatient,
  getDoctorQueue,
  callNextPatient,
  startConsultation,
  completeConsultation,
  skipPatient,
  getQueueStatus,
  closeQueue,
};
