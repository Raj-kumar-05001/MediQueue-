const express = require('express');
const { param, body, query } = require('express-validator');
const {
  checkInPatient,
  getDoctorQueue,
  callNextPatient,
  startConsultation,
  completeConsultation,
  skipPatient,
  getQueueStatus,
  closeQueue,
} = require('../controllers/queueController');
const { protect, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');

const router = express.Router();

const QUEUE_ENTRY_STATUSES = [
  'waiting',
  'called',
  'in-progress',
  'completed',
  'skipped',
  'cancelled',
];

// Patient's own queue status today
router.get(
  '/my-status',
  protect,
  authorize('patient'),
  [
    query('doctorId')
      .optional()
      .isMongoId()
      .withMessage('Invalid doctor ID'),
    validate,
  ],
  getQueueStatus
);

// Check in a confirmed appointment for today and generate a sequential token
router.post(
  '/check-in/:appointmentId',
  protect,
  authorize('receptionist', 'admin'),
  [
    param('appointmentId')
      .isMongoId()
      .withMessage('Invalid appointment ID'),
    validate,
  ],
  checkInPatient
);

// Get today's live queue for a doctor
router.get(
  '/doctor/:doctorId',
  protect,
  [
    param('doctorId')
      .isMongoId()
      .withMessage('Invalid doctor ID'),
    query('status')
      .optional()
      .isIn(QUEUE_ENTRY_STATUSES)
      .withMessage('Invalid queue entry status filter'),
    validate,
  ],
  getDoctorQueue
);

// Call the next waiting patient in today's queue
router.post(
  '/doctor/:doctorId/next',
  protect,
  authorize('doctor', 'receptionist'),
  [
    param('doctorId')
      .isMongoId()
      .withMessage('Invalid doctor ID'),
    validate,
  ],
  callNextPatient
);

// Close today's queue for a doctor
router.patch(
  '/doctor/:doctorId/close',
  protect,
  authorize('doctor', 'admin'),
  [
    param('doctorId')
      .isMongoId()
      .withMessage('Invalid doctor ID'),
    validate,
  ],
  closeQueue
);

// Start consultation for a queue entry
router.patch(
  '/entries/:id/start',
  protect,
  authorize('doctor'),
  [
    param('id')
      .isMongoId()
      .withMessage('Invalid queue entry ID'),
    validate,
  ],
  startConsultation
);

// Complete an in-progress consultation
router.patch(
  '/entries/:id/complete',
  protect,
  authorize('doctor'),
  [
    param('id')
      .isMongoId()
      .withMessage('Invalid queue entry ID'),
    body('notes')
      .optional({ values: 'null' })
      .isString()
      .withMessage('Notes must be a string')
      .trim()
      .isLength({ max: 2000 })
      .withMessage('Notes cannot exceed 2000 characters'),
    validate,
  ],
  completeConsultation
);

// Skip a waiting or called patient
router.patch(
  '/entries/:id/skip',
  protect,
  authorize('doctor', 'receptionist'),
  [
    param('id')
      .isMongoId()
      .withMessage('Invalid queue entry ID'),
    validate,
  ],
  skipPatient
);

module.exports = router;
