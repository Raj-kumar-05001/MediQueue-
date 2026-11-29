const express = require('express');
const { body, param, query } = require('express-validator');
const {
  addDoctor,
  getAllDoctors,
  getDoctorById,
  updateDoctor,
  toggleDoctorStatus,
  getDoctorProfile,
  updateDoctorProfile,
} = require('../controllers/doctorController');
const { protect, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');

const router = express.Router();

const doctorIdRule = [
  param('id').isMongoId().withMessage('Invalid doctor ID format'),
];

const addDoctorRules = [
  body('name')
    .trim()
    .notEmpty()
    .withMessage('Name is required')
    .isLength({ max: 100 })
    .withMessage('Name cannot exceed 100 characters'),
  body('email')
    .trim()
    .notEmpty()
    .withMessage('Email address is required')
    .isEmail()
    .withMessage('Please provide a valid email address'),
  body('phone')
    .optional({ values: 'falsy' })
    .trim()
    .isLength({ max: 20 })
    .withMessage('Phone number is too long'),
  body('password')
    .notEmpty()
    .withMessage('Password is required')
    .isLength({ min: 6 })
    .withMessage('Password must be at least 6 characters'),
  body('specialization')
    .trim()
    .notEmpty()
    .withMessage('Specialization is required'),
  body('qualification')
    .trim()
    .notEmpty()
    .withMessage('Qualification is required'),
  body('experience')
    .exists({ values: 'null' })
    .withMessage('Years of experience is required')
    .isFloat({ min: 0 })
    .withMessage('Experience cannot be negative')
    .toFloat(),
  body('consultationFee')
    .exists({ values: 'null' })
    .withMessage('Consultation fee is required')
    .isFloat({ min: 0 })
    .withMessage('Consultation fee cannot be negative')
    .toFloat(),
  body('appointmentDuration')
    .optional({ values: 'null' })
    .isInt({ min: 5, max: 120 })
    .withMessage('Slot duration must be between 5 and 120 minutes')
    .toInt(),
  body('bio')
    .optional({ values: 'null' })
    .trim()
    .isLength({ max: 1000 })
    .withMessage('Bio cannot exceed 1000 characters'),
  body('profileImage')
    .optional({ values: 'null' })
    .isString()
    .withMessage('Profile image must be a string URL')
    .trim(),
];

const listDoctorsRules = [
  query('page')
    .optional()
    .isInt({ min: 1 })
    .withMessage('Page must be a positive integer')
    .toInt(),
  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('Limit must be between 1 and 100')
    .toInt(),
  query('search')
    .optional()
    .isString()
    .withMessage('Search query must be text')
    .trim(),
];

const updateDoctorRules = [
  body('name')
    .optional()
    .trim()
    .notEmpty()
    .withMessage('Name cannot be empty')
    .isLength({ max: 100 })
    .withMessage('Name cannot exceed 100 characters'),
  body('email')
    .optional()
    .trim()
    .isEmail()
    .withMessage('Please provide a valid email address'),
  body('phone')
    .optional({ values: 'null' })
    .trim()
    .isLength({ max: 20 })
    .withMessage('Phone number is too long'),
  body('specialization')
    .optional()
    .trim()
    .notEmpty()
    .withMessage('Specialization cannot be empty'),
  body('qualification')
    .optional()
    .trim()
    .notEmpty()
    .withMessage('Qualification cannot be empty'),
  body('experience')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('Experience cannot be negative')
    .toFloat(),
  body('consultationFee')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('Consultation fee cannot be negative')
    .toFloat(),
  body('appointmentDuration')
    .optional()
    .isInt({ min: 5, max: 120 })
    .withMessage('Slot duration must be between 5 and 120 minutes')
    .toInt(),
  body('bio')
    .optional({ values: 'null' })
    .trim()
    .isLength({ max: 1000 })
    .withMessage('Bio cannot exceed 1000 characters'),
  body('profileImage')
    .optional({ values: 'null' })
    .isString()
    .withMessage('Profile image must be a string URL')
    .trim(),
  body('isActive')
    .optional()
    .isBoolean()
    .withMessage('isActive must be a boolean')
    .toBoolean(),
];

const toggleStatusRules = [
  body('isActive')
    .optional()
    .isBoolean()
    .withMessage('isActive must be a boolean')
    .toBoolean(),
];

const updateProfileRules = [
  body('bio')
    .optional({ values: 'null' })
    .trim()
    .isLength({ max: 1000 })
    .withMessage('Bio cannot exceed 1000 characters'),
  body('consultationFee')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('Consultation fee cannot be negative')
    .toFloat(),
  body('profileImage')
    .optional({ values: 'null' })
    .isString()
    .withMessage('Profile image must be a string URL')
    .trim(),
];

router.post('/', protect, authorize('admin'), addDoctorRules, validate, addDoctor);
router.get('/', listDoctorsRules, validate, getAllDoctors);

// Keep static /profile routes above /:id so "profile" is never parsed as an ObjectId
router.get('/profile', protect, authorize('doctor'), getDoctorProfile);
router.put(
  '/profile',
  protect,
  authorize('doctor'),
  updateProfileRules,
  validate,
  updateDoctorProfile
);

router.get('/:id', doctorIdRule, validate, getDoctorById);
router.put(
  '/:id',
  protect,
  authorize('admin'),
  doctorIdRule,
  updateDoctorRules,
  validate,
  updateDoctor
);
router.patch(
  '/:id/status',
  protect,
  authorize('admin'),
  doctorIdRule,
  toggleStatusRules,
  validate,
  toggleDoctorStatus
);

module.exports = router;
