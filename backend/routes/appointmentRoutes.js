const express = require('express');
const { body, param, query } = require('express-validator');
const {
  bookAppointment,
  getMyAppointments,
  getAllAppointments,
  getDoctorAppointments,
  getTodayAppointments,
  getAppointmentById,
  cancelAppointment,
  rescheduleAppointment,
  markNoShow,
} = require('../controllers/appointmentController');
const { protect, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');

const router = express.Router();

const TIME_24H_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

const appointmentIdRule = [
  param('id').isMongoId().withMessage('Invalid appointment ID'),
];

const paginationAndFilterRules = [
  query('page')
    .optional({ values: 'falsy' })
    .isInt({ min: 1 })
    .withMessage('page must be a positive integer'),
  query('limit')
    .optional({ values: 'falsy' })
    .isInt({ min: 1 })
    .withMessage('limit must be a positive integer'),
  query('doctorId')
    .optional({ values: 'falsy' })
    .isMongoId()
    .withMessage('Invalid doctorId filter'),
  query('patientId')
    .optional({ values: 'falsy' })
    .isMongoId()
    .withMessage('Invalid patientId filter'),
  query('date')
    .optional({ values: 'falsy' })
    .isISO8601({ strict: true })
    .withMessage('Invalid date format (expected YYYY-MM-DD)'),
];

const bookAppointmentRules = [
  body('doctorId')
    .notEmpty()
    .withMessage('Doctor ID is required')
    .isMongoId()
    .withMessage('Invalid doctor ID'),
  body('patientId')
    .optional({ values: 'falsy' })
    .isMongoId()
    .withMessage('Invalid patient ID'),
  body('appointmentType')
    .optional()
    .isIn(['scheduled', 'walk-in'])
    .withMessage("appointmentType must be either 'scheduled' or 'walk-in'"),
  body('appointmentDate')
    .if(
      (value, { req }) =>
        (req.body?.appointmentType || 'scheduled') === 'scheduled' ||
        (value !== undefined && value !== null && value !== '')
    )
    .trim()
    .notEmpty()
    .withMessage('Appointment date is required')
    .isISO8601({ strict: true })
    .withMessage('Invalid appointment date format (expected YYYY-MM-DD)'),
  body('startTime')
    .if(
      (value, { req }) =>
        (req.body?.appointmentType || 'scheduled') === 'scheduled' ||
        (value !== undefined && value !== null && value !== '')
    )
    .trim()
    .notEmpty()
    .withMessage('Start time is required for scheduled appointments')
    .matches(TIME_24H_REGEX)
    .withMessage('startTime must be in HH:MM 24-hour format'),
  body('endTime')
    .optional({ values: 'falsy' })
    .trim()
    .matches(TIME_24H_REGEX)
    .withMessage('endTime must be in HH:MM 24-hour format'),
  body('reason')
    .optional({ values: 'null' })
    .isString()
    .withMessage('Reason must be a string')
    .trim()
    .isLength({ max: 500 })
    .withMessage('Reason cannot exceed 500 characters'),
  body('notes')
    .optional({ values: 'null' })
    .isString()
    .withMessage('Notes must be a string')
    .trim()
    .isLength({ max: 2000 })
    .withMessage('Notes cannot exceed 2000 characters'),
];

const cancelAppointmentRules = [
  ...appointmentIdRule,
  body('cancellationReason')
    .optional({ values: 'null' })
    .isString()
    .withMessage('Cancellation reason must be a string')
    .trim()
    .isLength({ max: 500 })
    .withMessage('Cancellation reason cannot exceed 500 characters'),
  body('reason')
    .optional({ values: 'null' })
    .isString()
    .withMessage('Reason must be a string')
    .trim()
    .isLength({ max: 500 })
    .withMessage('Reason cannot exceed 500 characters'),
];

const rescheduleAppointmentRules = [
  ...appointmentIdRule,
  body().custom((value, { req }) => {
    const newDate = req.body?.appointmentDate || req.body?.newDate;
    const newStart = req.body?.startTime || req.body?.newStartTime;
    if (!newDate) {
      throw new Error('New appointmentDate is required to reschedule');
    }
    if (!newStart) {
      throw new Error('New startTime is required to reschedule');
    }
    return true;
  }),
  body('appointmentDate')
    .optional({ values: 'falsy' })
    .trim()
    .isISO8601({ strict: true })
    .withMessage('Invalid appointment date format (expected YYYY-MM-DD)'),
  body('newDate')
    .optional({ values: 'falsy' })
    .trim()
    .isISO8601({ strict: true })
    .withMessage('Invalid newDate format (expected YYYY-MM-DD)'),
  body('startTime')
    .optional({ values: 'falsy' })
    .trim()
    .matches(TIME_24H_REGEX)
    .withMessage('startTime must be in HH:MM 24-hour format'),
  body('newStartTime')
    .optional({ values: 'falsy' })
    .trim()
    .matches(TIME_24H_REGEX)
    .withMessage('newStartTime must be in HH:MM 24-hour format'),
  body('endTime')
    .optional({ values: 'falsy' })
    .trim()
    .matches(TIME_24H_REGEX)
    .withMessage('endTime must be in HH:MM 24-hour format'),
  body('newEndTime')
    .optional({ values: 'falsy' })
    .trim()
    .matches(TIME_24H_REGEX)
    .withMessage('newEndTime must be in HH:MM 24-hour format'),
  body('cancellationReason')
    .optional({ values: 'null' })
    .isString()
    .withMessage('Cancellation reason must be a string')
    .trim()
    .isLength({ max: 500 })
    .withMessage('Cancellation reason cannot exceed 500 characters'),
  body('reason')
    .optional({ values: 'null' })
    .isString()
    .withMessage('Reason must be a string')
    .trim()
    .isLength({ max: 500 })
    .withMessage('Reason cannot exceed 500 characters'),
  body('notes')
    .optional({ values: 'null' })
    .isString()
    .withMessage('Notes must be a string')
    .trim()
    .isLength({ max: 2000 })
    .withMessage('Notes cannot exceed 2000 characters'),
];

// Static paths must precede parameterized /:id routes
router.get(
  '/my',
  protect,
  authorize('patient'),
  paginationAndFilterRules,
  validate,
  getMyAppointments
);

router.get(
  '/today',
  protect,
  authorize('admin', 'doctor', 'receptionist'),
  paginationAndFilterRules,
  validate,
  getTodayAppointments
);

router.get(
  '/doctor',
  protect,
  authorize('doctor'),
  paginationAndFilterRules,
  validate,
  getDoctorAppointments
);

router.get(
  '/',
  protect,
  authorize('admin', 'receptionist'),
  paginationAndFilterRules,
  validate,
  getAllAppointments
);

router.post(
  '/',
  protect,
  authorize('patient', 'receptionist'),
  bookAppointmentRules,
  validate,
  bookAppointment
);

router.get(
  '/:id',
  protect,
  appointmentIdRule,
  validate,
  getAppointmentById
);

router.patch(
  '/:id/cancel',
  protect,
  cancelAppointmentRules,
  validate,
  cancelAppointment
);

router.patch(
  '/:id/reschedule',
  protect,
  authorize('patient', 'receptionist'),
  rescheduleAppointmentRules,
  validate,
  rescheduleAppointment
);

router.patch(
  '/:id/no-show',
  protect,
  authorize('receptionist', 'admin'),
  appointmentIdRule,
  validate,
  markNoShow
);

module.exports = router;
