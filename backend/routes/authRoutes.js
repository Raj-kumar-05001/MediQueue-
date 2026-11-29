const express = require('express');
const { body } = require('express-validator');
const {
  register,
  login,
  getProfile,
  updateProfile,
  changePassword,
  createStaffAccount,
} = require('../controllers/authController');
const { protect, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');

const router = express.Router();

// Validation rules for patient self-registration
const registerValidation = [
  body('name')
    .trim()
    .notEmpty()
    .withMessage('Please enter your full name')
    .isLength({ max: 100 })
    .withMessage('Name cannot exceed 100 characters'),
  body('email')
    .trim()
    .notEmpty()
    .withMessage('Email address is required')
    .isEmail()
    .withMessage('Please provide a valid email address')
    .toLowerCase(),
  body('phone')
    .trim()
    .notEmpty()
    .withMessage('Phone number is required')
    .isLength({ min: 7, max: 20 })
    .withMessage('Phone number must be between 7 and 20 characters')
    .matches(/^[+\d\s()-]+$/)
    .withMessage('Please provide a valid phone number'),
  body('password')
    .notEmpty()
    .withMessage('Password is required')
    .isString()
    .withMessage('Password must be text')
    .isLength({ min: 6 })
    .withMessage('Password must be at least 6 characters long'),
  body('dateOfBirth')
    .optional({ values: 'falsy' })
    .isISO8601()
    .withMessage('Please provide a valid date of birth (YYYY-MM-DD)')
    .custom((value) => {
      if (new Date(value) > new Date()) {
        throw new Error('Date of birth cannot be in the future');
      }
      return true;
    }),
  body('gender')
    .optional({ values: 'falsy' })
    .isIn(['male', 'female', 'other'])
    .withMessage('Gender must be male, female, or other'),
  body('address')
    .optional({ values: 'falsy' })
    .trim()
    .isLength({ max: 300 })
    .withMessage('Address cannot exceed 300 characters'),
  body('bloodGroup')
    .optional({ values: 'falsy' })
    .isIn(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'])
    .withMessage('Please provide a valid blood group (e.g. A+, O-, AB+)'),
];

// Validation rules for login
const loginValidation = [
  body('email')
    .trim()
    .notEmpty()
    .withMessage('Please enter your email address')
    .isEmail()
    .withMessage('Please provide a valid email address')
    .toLowerCase(),
  body('password')
    .notEmpty()
    .withMessage('Please enter your password'),
];

// Validation rules for profile updates (email & role changes are intentionally ignored/disallowed)
const updateProfileValidation = [
  body('name')
    .optional()
    .trim()
    .notEmpty()
    .withMessage('Name cannot be empty')
    .isLength({ max: 100 })
    .withMessage('Name cannot exceed 100 characters'),
  body('phone')
    .optional({ values: 'falsy' })
    .trim()
    .isLength({ min: 7, max: 20 })
    .withMessage('Phone number must be between 7 and 20 characters')
    .matches(/^[+\d\s()-]+$/)
    .withMessage('Please provide a valid phone number'),
  body('dateOfBirth')
    .optional({ values: 'falsy' })
    .isISO8601()
    .withMessage('Please provide a valid date of birth (YYYY-MM-DD)')
    .custom((value) => {
      if (new Date(value) > new Date()) {
        throw new Error('Date of birth cannot be in the future');
      }
      return true;
    }),
  body('gender')
    .optional({ values: 'falsy' })
    .isIn(['male', 'female', 'other'])
    .withMessage('Gender must be male, female, or other'),
  body('address')
    .optional({ values: 'null' })
    .trim()
    .isLength({ max: 300 })
    .withMessage('Address cannot exceed 300 characters'),
  body('bloodGroup')
    .optional({ values: 'falsy' })
    .isIn(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'])
    .withMessage('Please provide a valid blood group (e.g. A+, O-, AB+)'),
];

// Validation rules for password change (accepts either currentPassword or oldPassword)
const changePasswordValidation = [
  body('currentPassword').custom((value, { req }) => {
    const oldPassword = value || req.body.oldPassword;
    if (!oldPassword || typeof oldPassword !== 'string') {
      throw new Error('Current password is required');
    }
    return true;
  }),
  body('newPassword')
    .notEmpty()
    .withMessage('New password is required')
    .isString()
    .withMessage('New password must be text')
    .isLength({ min: 6 })
    .withMessage('New password must be at least 6 characters long'),
];

// Validation rules for admin staff creation (doctor / receptionist)
const createStaffValidation = [
  body('name')
    .trim()
    .notEmpty()
    .withMessage('Staff member full name is required')
    .isLength({ max: 100 })
    .withMessage('Name cannot exceed 100 characters'),
  body('email')
    .trim()
    .notEmpty()
    .withMessage('Email address is required')
    .isEmail()
    .withMessage('Please provide a valid email address')
    .toLowerCase(),
  body('phone')
    .optional({ values: 'falsy' })
    .trim()
    .isLength({ min: 7, max: 20 })
    .withMessage('Phone number must be between 7 and 20 characters')
    .matches(/^[+\d\s()-]+$/)
    .withMessage('Please provide a valid phone number'),
  body('password')
    .notEmpty()
    .withMessage('Password is required')
    .isString()
    .withMessage('Password must be text')
    .isLength({ min: 6 })
    .withMessage('Password must be at least 6 characters long'),
  body('role')
    .trim()
    .notEmpty()
    .withMessage('Staff role is required')
    .isIn(['doctor', 'receptionist'])
    .withMessage("Staff role must be either 'doctor' or 'receptionist'"),
  body('dateOfBirth')
    .optional({ values: 'falsy' })
    .isISO8601()
    .withMessage('Please provide a valid date of birth (YYYY-MM-DD)'),
  body('gender')
    .optional({ values: 'falsy' })
    .isIn(['male', 'female', 'other'])
    .withMessage('Gender must be male, female, or other'),
  body('address')
    .optional({ values: 'falsy' })
    .trim()
    .isLength({ max: 300 })
    .withMessage('Address cannot exceed 300 characters'),
  body('bloodGroup')
    .optional({ values: 'falsy' })
    .isIn(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'])
    .withMessage('Please provide a valid blood group (e.g. A+, O-, AB+)'),
  body('specialization')
    .optional({ values: 'falsy' })
    .trim()
    .notEmpty()
    .withMessage('Specialization cannot be empty'),
  body('qualification')
    .optional({ values: 'falsy' })
    .trim()
    .notEmpty()
    .withMessage('Qualification cannot be empty'),
  body('experience')
    .optional({ values: 'null' })
    .custom((value) => {
      if (value === '') return true;
      const num = Number(value);
      if (!Number.isFinite(num) || num < 0) {
        throw new Error('Experience must be a non-negative number');
      }
      return true;
    }),
  body('consultationFee')
    .optional({ values: 'null' })
    .custom((value) => {
      if (value === '') return true;
      const num = Number(value);
      if (!Number.isFinite(num) || num < 0) {
        throw new Error('Consultation fee must be a non-negative number');
      }
      return true;
    }),
  body('appointmentDuration')
    .optional({ values: 'null' })
    .custom((value) => {
      if (value === '') return true;
      const num = Number(value);
      if (!Number.isInteger(num) || num < 5 || num > 120) {
        throw new Error('Appointment duration must be an integer between 5 and 120 minutes');
      }
      return true;
    }),
  body('bio')
    .optional({ values: 'falsy' })
    .trim()
    .isLength({ max: 1000 })
    .withMessage('Bio cannot exceed 1000 characters'),
];

// Public routes
router.post('/register', registerValidation, validate, register);
router.post('/login', loginValidation, validate, login);

// Protected routes (any authenticated user)
router.get('/profile', protect, getProfile);
router.put('/profile', protect, updateProfileValidation, validate, updateProfile);
router.put('/change-password', protect, changePasswordValidation, validate, changePassword);

// Admin-only routes
router.post(
  '/create-staff',
  protect,
  authorize('admin'),
  createStaffValidation,
  validate,
  createStaffAccount
);

module.exports = router;
