const crypto = require('crypto');
const mongoose = require('mongoose');
const Payment = require('../models/Payment');
const Appointment = require('../models/Appointment');
const Doctor = require('../models/Doctor');
const { ErrorResponse } = require('../middleware/errorHandler');
const { createNotification } = require('./notificationController');
const {
  asyncHandler,
  parseDateRange,
  getPagination,
  buildPaginationMeta,
} = require('../utils/helpers');

const VALID_PAYMENT_STATUSES = ['created', 'authorized', 'captured', 'failed', 'refunded'];

const PAYMENT_POPULATE = [
  {
    path: 'appointmentId',
    select: 'appointmentDate startTime endTime status appointmentType paymentStatus',
  },
  {
    path: 'patientId',
    select: 'name email phone',
  },
  {
    path: 'doctorId',
    select: 'specialization consultationFee',
    populate: {
      path: 'userId',
      select: 'name email',
    },
  },
];

function getRazorpayKeyId() {
  return process.env.RAZORPAY_KEY_ID || 'rzp_test_demo_key';
}

function getRazorpayKeySecret() {
  return process.env.RAZORPAY_KEY_SECRET || 'demo_razorpay_secret';
}

function isLiveRazorpayConfigured() {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  return (
    process.env.RAZORPAY_LIVE === 'true' &&
    Boolean(keyId && keySecret) &&
    keyId !== 'rzp_test_your_key_id' &&
    keySecret !== 'your_razorpay_secret'
  );
}

/**
 * Create a Razorpay order via REST API when live mode is enabled,
 * or generate a realistic mock order for demo/local development.
 */
async function createGatewayOrder({ amountInPaise, currency, receipt }) {
  if (!isLiveRazorpayConfigured()) {
    return {
      orderId: `order_${crypto.randomBytes(10).toString('hex')}`,
      isMock: true,
    };
  }

  const credentials = Buffer.from(
    `${getRazorpayKeyId()}:${getRazorpayKeySecret()}`
  ).toString('base64');

  const response = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${credentials}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      amount: amountInPaise,
      currency,
      receipt,
    }),
  });

  if (!response.ok) {
    const errorBody = await response.text();
    throw new ErrorResponse(
      `Failed to create Razorpay order: ${errorBody || response.statusText}`,
      502
    );
  }

  const order = await response.json();
  return {
    orderId: order.id,
    isMock: false,
  };
}

/**
 * Constant-time string comparison for HMAC hex digests.
 */
function timingSafeHexEqual(expected, actual) {
  if (typeof expected !== 'string' || typeof actual !== 'string') {
    return false;
  }

  const expectedBuf = Buffer.from(expected, 'utf8');
  const actualBuf = Buffer.from(actual, 'utf8');

  if (expectedBuf.length !== actualBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

/**
 * @desc    Create a Razorpay payment order (or mock order in demo mode)
 * @route   POST /api/payments/create-order
 * @access  Patient
 */
const createPaymentOrder = asyncHandler(async (req, res, next) => {
  const { appointmentId, amount } = req.body;

  if (!appointmentId || !mongoose.isValidObjectId(appointmentId)) {
    return next(new ErrorResponse('Valid appointmentId is required', 400));
  }

  const appointment = await Appointment.findById(appointmentId).populate('doctorId');
  if (!appointment) {
    return next(new ErrorResponse('Appointment not found', 404));
  }

  if (appointment.patientId.toString() !== req.user._id.toString()) {
    return next(
      new ErrorResponse('Not authorized to create payment for this appointment', 403)
    );
  }

  if (appointment.status === 'cancelled') {
    return next(
      new ErrorResponse('Cannot create payment for a cancelled appointment', 400)
    );
  }

  if (appointment.paymentStatus === 'completed') {
    return next(
      new ErrorResponse('Payment has already been completed for this appointment', 400)
    );
  }

  const resolvedAmount =
    amount !== undefined && amount !== null
      ? Number(amount)
      : Number(appointment.doctorId?.consultationFee);

  if (!Number.isFinite(resolvedAmount) || resolvedAmount <= 0) {
    return next(new ErrorResponse('A valid positive payment amount is required', 400));
  }

  const currency = 'INR';
  const amountInPaise = Math.round(resolvedAmount * 100);
  const { orderId, isMock } = await createGatewayOrder({
    amountInPaise,
    currency,
    receipt: `apt_${appointment._id.toString().slice(-12)}_${Date.now()}`,
  });

  const doctorObjectId = appointment.doctorId?._id || appointment.doctorId;

  const payment = await Payment.create({
    appointmentId: appointment._id,
    patientId: req.user._id,
    doctorId: doctorObjectId,
    amount: resolvedAmount,
    currency,
    razorpayOrderId: orderId,
    status: 'created',
  });

  if (appointment.paymentStatus === 'not-required') {
    appointment.paymentStatus = 'pending';
    await appointment.save();
  }

  res.status(201).json({
    success: true,
    message: 'Payment order created successfully',
    data: {
      orderId,
      key: getRazorpayKeyId(),
      amount: resolvedAmount,
      amountInPaise,
      currency,
      paymentId: payment._id,
      appointmentId: appointment._id,
      isMock,
    },
  });
});

/**
 * @desc    Verify Razorpay payment signature using HMAC-SHA256 (idempotent)
 * @route   POST /api/payments/verify
 * @access  Patient
 */
const verifyPayment = asyncHandler(async (req, res, next) => {
  const { razorpayOrderId, razorpayPaymentId, razorpaySignature } = req.body;

  if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
    return next(
      new ErrorResponse(
        'razorpayOrderId, razorpayPaymentId, and razorpaySignature are required',
        400
      )
    );
  }

  const payment = await Payment.findOne({ razorpayOrderId });
  if (!payment) {
    return next(new ErrorResponse('Payment order not found', 404));
  }

  if (payment.patientId.toString() !== req.user._id.toString()) {
    return next(
      new ErrorResponse('Not authorized to verify this payment', 403)
    );
  }

  // Idempotent return if this payment order has already been verified & captured
  if (payment.status === 'captured') {
    await Appointment.updateOne(
      { _id: payment.appointmentId, paymentStatus: { $ne: 'completed' } },
      { $set: { paymentStatus: 'completed' } }
    );

    return res.status(200).json({
      success: true,
      message: 'Payment already verified',
      data: payment,
    });
  }

  if (payment.status === 'refunded') {
    return next(new ErrorResponse('Payment has already been refunded', 400));
  }

  const expectedSignature = crypto
    .createHmac('sha256', getRazorpayKeySecret())
    .update(`${razorpayOrderId}|${razorpayPaymentId}`)
    .digest('hex');

  const isSignatureValid = timingSafeHexEqual(expectedSignature, String(razorpaySignature));

  if (!isSignatureValid) {
    payment.status = 'failed';
    payment.razorpayPaymentId = razorpayPaymentId;
    payment.razorpaySignature = razorpaySignature;
    await payment.save();

    return next(new ErrorResponse('Payment signature verification failed', 400));
  }

  payment.status = 'captured';
  payment.razorpayPaymentId = razorpayPaymentId;
  payment.razorpaySignature = razorpaySignature;
  await payment.save();

  await Appointment.findByIdAndUpdate(payment.appointmentId, {
    paymentStatus: 'completed',
  });

  // Notify patient without letting notification failures break payment confirmation
  try {
    await createNotification(
      {
        userId: payment.patientId,
        title: 'Payment Confirmed',
        message: `Your payment of ${payment.currency} ${payment.amount} has been confirmed.`,
        type: 'payment',
        relatedId: payment._id,
        relatedModel: 'Payment',
      },
      req.app?.get('io')
    );
  } catch (notifyErr) {
    console.warn(`Failed to send payment notification: ${notifyErr.message}`);
  }

  res.status(200).json({
    success: true,
    message: 'Payment verified successfully',
    data: payment,
  });
});

/**
 * @desc    Get payment history (patient sees own, admin sees all) with pagination & date filters
 * @route   GET /api/payments
 * @access  Protected
 */
const getPaymentHistory = asyncHandler(async (req, res, next) => {
  const { page, limit, skip } = getPagination(req.query, 10, 100);
  const filter = {};

  if (req.user.role === 'patient') {
    filter.patientId = req.user._id;
  } else if (req.user.role === 'doctor') {
    const doctor = await Doctor.findOne({ userId: req.user._id }).select('_id').lean();
    if (!doctor) {
      return next(new ErrorResponse('Doctor profile not found', 404));
    }
    filter.doctorId = doctor._id;
  } else if (req.user.role === 'admin') {
    if (req.query.patientId && mongoose.isValidObjectId(req.query.patientId)) {
      filter.patientId = req.query.patientId;
    }
    if (req.query.doctorId && mongoose.isValidObjectId(req.query.doctorId)) {
      filter.doctorId = req.query.doctorId;
    }
  } else {
    return next(
      new ErrorResponse(
        `Role '${req.user.role}' is not authorized to view payment history`,
        403
      )
    );
  }

  if (req.query.status && VALID_PAYMENT_STATUSES.includes(req.query.status)) {
    filter.status = req.query.status;
  }

  const { start, end } = parseDateRange(req.query.startDate, req.query.endDate);
  if (start || end) {
    filter.createdAt = {};
    if (start) filter.createdAt.$gte = start;
    if (end) filter.createdAt.$lte = end;
  }

  const [payments, total] = await Promise.all([
    Payment.find(filter)
      .populate(PAYMENT_POPULATE)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Payment.countDocuments(filter),
  ]);

  res.status(200).json({
    success: true,
    data: payments,
    pagination: buildPaginationMeta(total, page, limit),
  });
});

/**
 * @desc    Get single payment details
 * @route   GET /api/payments/:id
 * @access  Protected
 */
const getPaymentById = asyncHandler(async (req, res, next) => {
  const payment = await Payment.findById(req.params.id)
    .populate(PAYMENT_POPULATE)
    .lean();

  if (!payment) {
    return next(new ErrorResponse('Payment not found', 404));
  }

  const paymentPatientId = (payment.patientId?._id || payment.patientId).toString();
  const paymentDoctorId = (payment.doctorId?._id || payment.doctorId).toString();

  let isAuthorized = req.user.role === 'admin';
  if (req.user.role === 'patient') {
    isAuthorized = paymentPatientId === req.user._id.toString();
  } else if (req.user.role === 'doctor') {
    const doctor = await Doctor.findOne({ userId: req.user._id }).select('_id').lean();
    isAuthorized = Boolean(doctor && paymentDoctorId === doctor._id.toString());
  }

  if (!isAuthorized) {
    return next(new ErrorResponse('Not authorized to access this payment', 403));
  }

  res.status(200).json({
    success: true,
    data: payment,
  });
});

/**
 * @desc    Record or confirm a consultation payment (Cash, UPI, Card, or Online)
 * @route   POST /api/payments/record
 * @access  Protected (admin, receptionist, doctor, patient)
 */
const recordPayment = asyncHandler(async (req, res, next) => {
  const { appointmentId, paymentMethod = 'cash', notes, amount: customAmount } = req.body;

  if (!mongoose.isValidObjectId(appointmentId)) {
    return next(new ErrorResponse('Invalid appointment ID', 400));
  }

  const appointment = await Appointment.findById(appointmentId).populate('doctorId');
  if (!appointment) {
    return next(new ErrorResponse('Appointment not found', 404));
  }

  // Authorization check: patient can only pay their own appointment
  if (req.user.role === 'patient' && String(appointment.patientId) !== String(req.user._id)) {
    return next(new ErrorResponse('Not authorized to pay for this appointment', 403));
  }

  const amount =
    Number(customAmount) > 0 ? Number(customAmount) : appointment.doctorId?.consultationFee || 0;

  // Create payment record
  const payment = await Payment.create({
    appointmentId: appointment._id,
    patientId: appointment.patientId,
    doctorId: appointment.doctorId?._id || appointment.doctorId,
    amount,
    currency: 'INR',
    status: 'captured',
    paymentMethod: ['cash', 'upi', 'card', 'online', 'other'].includes(paymentMethod)
      ? paymentMethod
      : req.user.role === 'patient'
      ? 'online'
      : 'cash',
    notes: notes || `Paid via ${paymentMethod} (${req.user.role})`,
    razorpayPaymentId: `PAY-${Date.now()}-${Math.random().toString(36).substring(2, 7).toUpperCase()}`,
  });

  appointment.paymentStatus = 'completed';
  await appointment.save();

  // Socket notification to refresh queues/dashboards
  try {
    const io = req.app?.get('io');
    if (io) {
      io.to(`user:${appointment.patientId}`).emit('payment:updated', {
        appointmentId: appointment._id,
        paymentStatus: 'completed',
      });
      io.to('dashboard:doctor').emit('payment:updated', { appointmentId: appointment._id });
      io.to('dashboard:receptionist').emit('payment:updated', { appointmentId: appointment._id });
    }
  } catch (err) {
    // Non-fatal
  }

  return res.status(200).json({
    success: true,
    message: `Payment of ₹${amount} recorded successfully.`,
    data: {
      appointment,
      payment,
    },
  });
});

module.exports = {
  createPaymentOrder,
  verifyPayment,
  getPaymentHistory,
  getPaymentById,
  recordPayment,
};
