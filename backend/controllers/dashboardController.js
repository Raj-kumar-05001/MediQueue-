const mongoose = require('mongoose');
const User = require('../models/User');
const Doctor = require('../models/Doctor');
const Appointment = require('../models/Appointment');
const Queue = require('../models/Queue');
const QueueEntry = require('../models/QueueEntry');
const Payment = require('../models/Payment');
const { ErrorResponse } = require('../middleware/errorHandler');
const {
  asyncHandler,
  getClinicDate,
  getClinicTimezone,
  shiftDateString,
  getUtcDayBounds,
  getClinicMonthBounds,
  parseDateRange,
} = require('../utils/helpers');

const APPOINTMENT_STATUSES = [
  'pending',
  'confirmed',
  'checked-in',
  'in-queue',
  'in-progress',
  'completed',
  'cancelled',
  'no-show',
];

const APPOINTMENT_POPULATE = [
  { path: 'patientId', select: 'name email phone profileImage' },
  {
    path: 'doctorId',
    select: 'specialization qualification consultationFee',
    populate: { path: 'userId', select: 'name email phone profileImage' },
  },
];

/**
 * Initialize a zeroed status map for all valid appointment statuses.
 */
function buildStatusBreakdown(rows = []) {
  const breakdown = Object.fromEntries(APPOINTMENT_STATUSES.map((s) => [s, 0]));
  let count = 0;

  for (const row of rows) {
    const key = row._id || row.status;
    if (key in breakdown) {
      breakdown[key] = row.count;
    }
    count += row.count;
  }

  return { count, byStatus: breakdown };
}

/**
 * Shared aggregation to compute 7-day appointment counts grouped by clinic date,
 * zero-filling days without appointments for continuous chart rendering.
 */
async function getWeeklyAppointmentSeries(baseMatch, todayStr) {
  const startDateStr = shiftDateString(todayStr, -6);
  const { start: weekStart } = getUtcDayBounds(startDateStr);
  const { end: todayEnd } = getUtcDayBounds(todayStr);

  const aggregated = await Appointment.aggregate([
    {
      $match: {
        ...baseMatch,
        appointmentDate: { $gte: weekStart, $lte: todayEnd },
      },
    },
    {
      $group: {
        _id: {
          $dateToString: {
            format: '%Y-%m-%d',
            date: '$appointmentDate',
            timezone: 'UTC',
          },
        },
        count: { $sum: 1 },
        completed: {
          $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] },
        },
        cancelled: {
          $sum: { $cond: [{ $eq: ['$status', 'cancelled'] }, 1, 0] },
        },
      },
    },
    { $sort: { _id: 1 } },
  ]);

  const byDateMap = new Map(aggregated.map((item) => [item._id, item]));
  const series = [];

  for (let offset = -6; offset <= 0; offset++) {
    const date = shiftDateString(todayStr, offset);
    const entry = byDateMap.get(date);
    series.push({
      date,
      count: entry?.count || 0,
      completed: entry?.completed || 0,
      cancelled: entry?.cancelled || 0,
    });
  }

  return series;
}

/**
 * Fetch all open queues for a clinic date and enrich them with waiting/in-progress/completed counts.
 */
async function getEnrichedActiveQueues(queueDate) {
  const queues = await Queue.find({ queueDate, status: 'open' })
    .populate({
      path: 'doctorId',
      select: 'specialization qualification consultationFee profileImage',
      populate: { path: 'userId', select: 'name email phone profileImage' },
    })
    .populate({
      path: 'currentEntryId',
      select: 'tokenNumber status calledAt startedAt',
      populate: { path: 'patientId', select: 'name phone' },
    })
    .sort({ createdAt: 1 })
    .lean();

  if (!queues.length) {
    return [];
  }

  const queueIds = queues.map((q) => q._id);
  const entryStats = await QueueEntry.aggregate([
    { $match: { queueId: { $in: queueIds } } },
    {
      $group: {
        _id: '$queueId',
        waitingCount: {
          $sum: { $cond: [{ $in: ['$status', ['waiting', 'called']] }, 1, 0] },
        },
        inProgressCount: {
          $sum: { $cond: [{ $eq: ['$status', 'in-progress'] }, 1, 0] },
        },
        completedCount: {
          $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] },
        },
        totalEntries: { $sum: 1 },
      },
    },
  ]);

  const statsMap = new Map(entryStats.map((s) => [s._id.toString(), s]));

  return queues.map((queue) => {
    const stats = statsMap.get(queue._id.toString());
    return {
      ...queue,
      waitingCount: stats?.waitingCount || 0,
      inProgressCount: stats?.inProgressCount || 0,
      completedCount: stats?.completedCount || 0,
      totalEntries: stats?.totalEntries || 0,
    };
  });
}

/**
 * Shared $lookup stages to resolve doctor name and specialization from a grouped _id = doctorId.
 */
function buildDoctorLookupStages() {
  return [
    {
      $lookup: {
        from: Doctor.collection.name,
        localField: '_id',
        foreignField: '_id',
        as: 'doctor',
      },
    },
    {
      $unwind: {
        path: '$doctor',
        preserveNullAndEmptyArrays: true,
      },
    },
    {
      $lookup: {
        from: User.collection.name,
        localField: 'doctor.userId',
        foreignField: '_id',
        as: 'user',
      },
    },
    {
      $unwind: {
        path: '$user',
        preserveNullAndEmptyArrays: true,
      },
    },
  ];
}

/**
 * @desc    Admin dashboard statistics
 * @route   GET /api/dashboard/admin
 * @access  Admin
 */
const getAdminStats = asyncHandler(async (req, res) => {
  const todayStr = getClinicDate();
  const { start: todayStart, end: todayEnd } = getUtcDayBounds(todayStr);
  const { start: monthStart, end: monthEnd } = getClinicMonthBounds(todayStr);

  const [
    totalDoctors,
    totalPatients,
    totalReceptionists,
    todayStatusAgg,
    weeklyAppointments,
    monthlyRevenueAgg,
    activeQueues,
    recentAppointments,
  ] = await Promise.all([
    Doctor.countDocuments({ isActive: true }),
    User.countDocuments({ role: 'patient' }),
    User.countDocuments({ role: 'receptionist' }),
    Appointment.aggregate([
      { $match: { appointmentDate: { $gte: todayStart, $lte: todayEnd } } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]),
    getWeeklyAppointmentSeries({}, todayStr),
    Payment.aggregate([
      {
        $match: {
          status: 'captured',
          createdAt: { $gte: monthStart, $lte: monthEnd },
        },
      },
      { $group: { _id: null, total: { $sum: '$amount' } } },
    ]),
    getEnrichedActiveQueues(todayStr),
    Appointment.find()
      .populate(APPOINTMENT_POPULATE)
      .sort({ createdAt: -1 })
      .limit(10)
      .lean(),
  ]);

  res.status(200).json({
    success: true,
    data: {
      totalDoctors,
      totalPatients,
      totalReceptionists,
      todayAppointments: buildStatusBreakdown(todayStatusAgg),
      weeklyAppointments,
      monthlyRevenue: monthlyRevenueAgg[0]?.total || 0,
      activeQueues,
      activeQueuesCount: activeQueues.length,
      recentAppointments,
    },
  });
});

/**
 * @desc    Doctor dashboard statistics
 * @route   GET /api/dashboard/doctor
 * @access  Doctor
 */
const getDoctorStats = asyncHandler(async (req, res, next) => {
  const doctor = await Doctor.findOne({ userId: req.user._id }).lean();
  if (!doctor) {
    return next(new ErrorResponse('Doctor profile not found for this user', 404));
  }

  const todayStr = getClinicDate();
  const { start: todayStart, end: todayEnd } = getUtcDayBounds(todayStr);
  const tomorrowStr = shiftDateString(todayStr, 1);
  const { start: tomorrowStart, end: tomorrowEnd } = getUtcDayBounds(tomorrowStr);

  const [
    todayAppointmentsList,
    weeklyAppointments,
    totalPatientsSeen,
    avgConsultAgg,
    todayQueue,
    tomorrowAppointmentsCount,
    upcomingAppointmentsCount,
  ] = await Promise.all([
    Appointment.find({
      doctorId: doctor._id,
      appointmentDate: { $gte: todayStart, $lte: todayEnd },
    })
      .populate('patientId', 'name email phone gender dateOfBirth bloodGroup profileImage')
      .sort({ startTime: 1, createdAt: 1 })
      .lean(),
    getWeeklyAppointmentSeries({ doctorId: doctor._id }, todayStr),
    Appointment.countDocuments({ doctorId: doctor._id, status: 'completed' }),
    QueueEntry.aggregate([
      {
        $match: {
          doctorId: doctor._id,
          status: 'completed',
          startedAt: { $ne: null },
          completedAt: { $ne: null },
        },
      },
      {
        $project: {
          durationMinutes: {
            $divide: [{ $subtract: ['$completedAt', '$startedAt'] }, 60000],
          },
        },
      },
      { $match: { durationMinutes: { $gte: 0 } } },
      { $group: { _id: null, avgMinutes: { $avg: '$durationMinutes' } } },
    ]),
    Queue.findOne({ doctorId: doctor._id, queueDate: todayStr, status: 'open' })
      .select('_id')
      .lean(),
    Appointment.countDocuments({
      doctorId: doctor._id,
      appointmentDate: { $gte: tomorrowStart, $lte: tomorrowEnd },
      status: { $in: ['pending', 'confirmed'] },
    }),
    Appointment.countDocuments({
      doctorId: doctor._id,
      appointmentDate: { $gt: todayEnd },
      status: { $in: ['pending', 'confirmed'] },
    }),
  ]);

  const currentQueueLength = todayQueue
    ? await QueueEntry.countDocuments({
        queueId: todayQueue._id,
        status: { $in: ['waiting', 'called'] },
      })
    : 0;

  const rawAvg = avgConsultAgg[0]?.avgMinutes;
  const averageConsultationTime =
    rawAvg !== undefined && rawAvg !== null ? Math.round(rawAvg * 10) / 10 : 0;

  res.status(200).json({
    success: true,
    data: {
      todayAppointments: {
        count: todayAppointmentsList.length,
        list: todayAppointmentsList,
      },
      weeklyAppointments,
      totalPatientsSeen,
      averageConsultationTime,
      currentQueueLength,
      tomorrowAppointmentsCount: tomorrowAppointmentsCount || 0,
      upcomingAppointmentsCount: upcomingAppointmentsCount || 0,
    },
  });
});

/**
 * @desc    Receptionist dashboard statistics
 * @route   GET /api/dashboard/receptionist
 * @access  Receptionist
 */
const getReceptionistStats = asyncHandler(async (req, res) => {
  const todayStr = getClinicDate();
  const { start: todayStart, end: todayEnd } = getUtcDayBounds(todayStr);

  const [todayAppointmentsList, activeQueues, recentCheckIns] = await Promise.all([
    Appointment.find({
      appointmentDate: { $gte: todayStart, $lte: todayEnd },
    })
      .populate(APPOINTMENT_POPULATE)
      .sort({ startTime: 1, createdAt: 1 })
      .lean(),
    getEnrichedActiveQueues(todayStr),
    QueueEntry.find()
      .populate('patientId', 'name phone email')
      .populate({
        path: 'doctorId',
        select: 'specialization',
        populate: { path: 'userId', select: 'name' },
      })
      .populate('appointmentId', 'appointmentDate startTime appointmentType status')
      .populate('queueId', 'queueDate status')
      .sort({ checkedInAt: -1, createdAt: -1 })
      .limit(10)
      .lean(),
  ]);

  const statusCounts = {};
  for (const apt of todayAppointmentsList) {
    statusCounts[apt.status] = (statusCounts[apt.status] || 0) + 1;
  }
  const todayBreakdown = buildStatusBreakdown(
    Object.entries(statusCounts).map(([status, count]) => ({ _id: status, count }))
  );

  const pendingCheckInsList = todayAppointmentsList.filter(
    (apt) => apt.status === 'confirmed'
  );

  res.status(200).json({
    success: true,
    data: {
      todayAppointments: {
        ...todayBreakdown,
        list: todayAppointmentsList,
      },
      pendingCheckIns: {
        count: pendingCheckInsList.length,
        list: pendingCheckInsList,
      },
      activeQueues,
      activeQueuesCount: activeQueues.length,
      recentCheckIns,
    },
  });
});

/**
 * @desc    Appointment analytics report grouped by status, doctor, and day
 * @route   GET /api/dashboard/reports/appointments
 * @access  Admin
 */
const getAppointmentReport = asyncHandler(async (req, res) => {
  const { start, end } = parseDateRange(req.query.startDate, req.query.endDate, 30, {
    utcDateOnly: true,
  });

  const matchStage = {
    appointmentDate: { $gte: start, $lte: end },
  };

  if (req.query.doctorId && mongoose.isValidObjectId(req.query.doctorId)) {
    matchStage.doctorId = new mongoose.Types.ObjectId(req.query.doctorId);
  }

  const [byStatus, byDoctor, byDay] = await Promise.all([
    Appointment.aggregate([
      { $match: matchStage },
      { $group: { _id: '$status', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $project: { _id: 0, status: '$_id', count: 1 } },
    ]),
    Appointment.aggregate([
      { $match: matchStage },
      {
        $group: {
          _id: '$doctorId',
          total: { $sum: 1 },
          completed: {
            $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] },
          },
          cancelled: {
            $sum: { $cond: [{ $eq: ['$status', 'cancelled'] }, 1, 0] },
          },
          noShow: {
            $sum: { $cond: [{ $eq: ['$status', 'no-show'] }, 1, 0] },
          },
        },
      },
      ...buildDoctorLookupStages(),
      { $sort: { total: -1 } },
      {
        $project: {
          _id: 0,
          doctorId: '$_id',
          doctorName: { $ifNull: ['$user.name', 'Unknown Doctor'] },
          specialization: { $ifNull: ['$doctor.specialization', ''] },
          total: 1,
          completed: 1,
          cancelled: 1,
          noShow: 1,
        },
      },
    ]),
    Appointment.aggregate([
      { $match: matchStage },
      {
        $group: {
          _id: {
            $dateToString: {
              format: '%Y-%m-%d',
              date: '$appointmentDate',
              timezone: 'UTC',
            },
          },
          count: { $sum: 1 },
          completed: {
            $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] },
          },
          cancelled: {
            $sum: { $cond: [{ $eq: ['$status', 'cancelled'] }, 1, 0] },
          },
        },
      },
      { $sort: { _id: 1 } },
      {
        $project: {
          _id: 0,
          date: '$_id',
          count: 1,
          completed: 1,
          cancelled: 1,
        },
      },
    ]),
  ]);

  const totalAppointments = byStatus.reduce((acc, item) => acc + item.count, 0);

  res.status(200).json({
    success: true,
    data: {
      dateRange: { startDate: start, endDate: end },
      totalAppointments,
      byStatus,
      byDoctor,
      byDay,
    },
  });
});

/**
 * @desc    Revenue analytics report grouped by day and doctor
 * @route   GET /api/dashboard/reports/revenue
 * @access  Admin
 */
const getRevenueReport = asyncHandler(async (req, res) => {
  const { start, end } = parseDateRange(req.query.startDate, req.query.endDate, 30);
  const timezone = getClinicTimezone();

  const matchStage = {
    status: 'captured',
    createdAt: { $gte: start, $lte: end },
  };

  if (req.query.doctorId && mongoose.isValidObjectId(req.query.doctorId)) {
    matchStage.doctorId = new mongoose.Types.ObjectId(req.query.doctorId);
  }

  const [summaryAgg, byDay, byDoctor] = await Promise.all([
    Payment.aggregate([
      { $match: matchStage },
      {
        $group: {
          _id: null,
          totalRevenue: { $sum: '$amount' },
          totalTransactions: { $sum: 1 },
          averageTransaction: { $avg: '$amount' },
        },
      },
    ]),
    Payment.aggregate([
      { $match: matchStage },
      {
        $group: {
          _id: {
            $dateToString: {
              format: '%Y-%m-%d',
              date: '$createdAt',
              timezone,
            },
          },
          total: { $sum: '$amount' },
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
      {
        $project: {
          _id: 0,
          date: '$_id',
          total: 1,
          count: 1,
        },
      },
    ]),
    Payment.aggregate([
      { $match: matchStage },
      {
        $group: {
          _id: '$doctorId',
          total: { $sum: '$amount' },
          count: { $sum: 1 },
        },
      },
      ...buildDoctorLookupStages(),
      { $sort: { total: -1 } },
      {
        $project: {
          _id: 0,
          doctorId: '$_id',
          doctorName: { $ifNull: ['$user.name', 'Unknown Doctor'] },
          specialization: { $ifNull: ['$doctor.specialization', ''] },
          total: 1,
          count: 1,
        },
      },
    ]),
  ]);

  const summary = summaryAgg[0] || {
    totalRevenue: 0,
    totalTransactions: 0,
    averageTransaction: 0,
  };

  res.status(200).json({
    success: true,
    data: {
      dateRange: { startDate: start, endDate: end },
      totalRevenue: summary.totalRevenue || 0,
      totalTransactions: summary.totalTransactions || 0,
      averageTransaction: summary.averageTransaction
        ? Math.round(summary.averageTransaction * 100) / 100
        : 0,
      byDay,
      byDoctor,
    },
  });
});

module.exports = {
  getAdminStats,
  getDoctorStats,
  getReceptionistStats,
  getAppointmentReport,
  getRevenueReport,
};
