const express = require('express');
const { body, param } = require('express-validator');
const {
  createPaymentOrder,
  verifyPayment,
  getPaymentHistory,
  getPaymentById,
  recordPayment,
} = require('../controllers/paymentController');
const { protect, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');

const router = express.Router();

router.use(protect);

const createOrderValidation = [
  body('appointmentId')
    .notEmpty()
    .withMessage('Appointment ID is required')
    .isMongoId()
    .withMessage('Invalid appointment ID'),
  body('amount')
    .optional({ values: 'null' })
    .isFloat({ gt: 0 })
    .withMessage('Amount must be a positive number'),
];

const verifyPaymentValidation = [
  body('razorpayOrderId')
    .trim()
    .notEmpty()
    .withMessage('razorpayOrderId is required'),
  body('razorpayPaymentId')
    .trim()
    .notEmpty()
    .withMessage('razorpayPaymentId is required'),
  body('razorpaySignature')
    .trim()
    .notEmpty()
    .withMessage('razorpaySignature is required'),
];

router.post(
  '/create-order',
  authorize('patient'),
  createOrderValidation,
  validate,
  createPaymentOrder
);

router.post(
  '/verify',
  authorize('patient'),
  verifyPaymentValidation,
  validate,
  verifyPayment
);

router.post(
  '/record',
  authorize('admin', 'receptionist', 'doctor', 'patient'),
  [
    body('appointmentId')
      .notEmpty()
      .withMessage('Appointment ID is required')
      .isMongoId()
      .withMessage('Invalid appointment ID'),
    body('paymentMethod')
      .optional()
      .isIn(['cash', 'upi', 'card', 'online', 'other'])
      .withMessage('Invalid payment method'),
    body('amount')
      .optional({ values: 'null' })
      .isFloat({ min: 0 })
      .withMessage('Amount must be a non-negative number'),
  ],
  validate,
  recordPayment
);

router.get('/', getPaymentHistory);

router.get(
  '/:id',
  [param('id').isMongoId().withMessage('Invalid payment ID')],
  validate,
  getPaymentById
);

module.exports = router;
