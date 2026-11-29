const express = require('express');
const { body, param } = require('express-validator');
const {
  getAllPatients,
  getPatientById,
  registerWalkIn,
  getPatientHistory,
} = require('../controllers/patientController');
const { protect, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');

const router = express.Router();

router.use(protect);

const idParamValidation = [
  param('id').isMongoId().withMessage('Invalid patient ID'),
];

const walkInValidation = [
  body('name')
    .trim()
    .notEmpty()
    .withMessage('Patient name is required')
    .isLength({ max: 100 })
    .withMessage('Name cannot exceed 100 characters'),
  body('phone')
    .trim()
    .notEmpty()
    .withMessage('Phone number is required')
    .isLength({ max: 20 })
    .withMessage('Phone number is too long'),
  body('email')
    .optional({ values: 'falsy' })
    .trim()
    .isEmail()
    .withMessage('Please provide a valid email address'),
  body('gender')
    .optional({ values: 'falsy' })
    .isIn(['male', 'female', 'other'])
    .withMessage('Gender must be male, female, or other'),
  body('bloodGroup')
    .optional({ values: 'falsy' })
    .isIn(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'])
    .withMessage('Invalid blood group'),
];

router.get('/', authorize('admin', 'receptionist'), getAllPatients);

router.post(
  '/walk-in',
  authorize('receptionist'),
  walkInValidation,
  validate,
  registerWalkIn
);

router.get(
  '/:id/history',
  idParamValidation,
  validate,
  getPatientHistory
);

router.get(
  '/:id',
  authorize('admin', 'receptionist', 'doctor'),
  idParamValidation,
  validate,
  getPatientById
);

module.exports = router;
