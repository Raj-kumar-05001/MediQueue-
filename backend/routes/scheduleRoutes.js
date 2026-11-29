const express = require('express');
const { body, param, query } = require('express-validator');
const {
  setSchedule,
  getSchedule,
  addException,
  getExceptions,
  deleteException,
  getAvailableSlots,
} = require('../controllers/scheduleController');
const { protect, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');

const router = express.Router();

const TIME_FORMAT_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

const doctorIdValidation = param('doctorId').isMongoId().withMessage('Invalid doctor ID');

const optionalTimeRule = (fieldName) =>
  body(fieldName)
    .optional({ values: 'null' })
    .custom((val) => {
      if (val === '') return true;
      return typeof val === 'string' && TIME_FORMAT_REGEX.test(val.trim());
    })
    .withMessage(`${fieldName} must be in HH:MM 24-hour format`);

const setScheduleValidation = [
  doctorIdValidation,
  body().custom((value, { req }) => {
    const days = Array.isArray(req.body)
      ? req.body
      : req.body?.schedules ?? req.body?.days;

    if (!Array.isArray(days) || days.length === 0) {
      throw new Error(
        'Please provide a non-empty array of day schedule configurations'
      );
    }

    return true;
  }),
];

const addExceptionValidation = [
  doctorIdValidation,
  body('exceptionDate').notEmpty().withMessage('Exception date is required'),
  body('isAvailable')
    .optional()
    .isBoolean({ strict: true })
    .withMessage('isAvailable must be a boolean'),
  body('reason')
    .optional({ values: 'null' })
    .isString()
    .withMessage('Reason must be a string')
    .trim()
    .isLength({ max: 250 })
    .withMessage('Reason cannot exceed 250 characters'),
  optionalTimeRule('startTime'),
  optionalTimeRule('endTime'),
];

const getExceptionsValidation = [doctorIdValidation];

const deleteExceptionValidation = [
  doctorIdValidation,
  param('exceptionId').isMongoId().withMessage('Invalid exception ID'),
];

const getAvailableSlotsValidation = [
  doctorIdValidation,
  query('date')
    .trim()
    .notEmpty()
    .withMessage('Query parameter date is required in YYYY-MM-DD format')
    .matches(/^\d{4}-\d{2}-\d{2}$/)
    .withMessage('date must be in YYYY-MM-DD format'),
];

// Schedule routes
router.post(
  '/:doctorId',
  protect,
  authorize('doctor', 'admin'),
  setScheduleValidation,
  validate,
  setSchedule
);

router.get('/:doctorId', doctorIdValidation, validate, getSchedule);

router.post(
  '/:doctorId/exceptions',
  protect,
  authorize('doctor', 'admin'),
  addExceptionValidation,
  validate,
  addException
);

router.get('/:doctorId/exceptions', getExceptionsValidation, validate, getExceptions);

router.delete(
  '/:doctorId/exceptions/:exceptionId',
  protect,
  authorize('doctor', 'admin'),
  deleteExceptionValidation,
  validate,
  deleteException
);

router.get('/:doctorId/slots', getAvailableSlotsValidation, validate, getAvailableSlots);

module.exports = router;
