const crypto = require('crypto');
const User = require('../models/User');
const Appointment = require('../models/Appointment');
const { ErrorResponse } = require('../middleware/errorHandler');
const {
  asyncHandler,
  getPagination,
  buildPaginationMeta,
} = require('../utils/helpers');

const STAFF_ROLES = ['admin', 'receptionist', 'doctor'];

const APPOINTMENT_DOCTOR_POPULATE = {
  path: 'doctorId',
  select: 'specialization qualification consultationFee profileImage',
  populate: {
    path: 'userId',
    select: 'name email phone profileImage',
  },
};

/**
 * Escape special regex characters in user search input to prevent ReDoS/syntax errors.
 */
function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Fetch a patient user document (excluding password) or throw 404.
 */
async function findPatientOrThrow(patientId, projection = '-password') {
  const patient = await User.findOne({ _id: patientId, role: 'patient' })
    .select(projection)
    .lean();

  if (!patient) {
    throw new ErrorResponse('Patient not found', 404);
  }

  return patient;
}

/**
 * @desc    List patients with search (name, phone, email) and pagination
 * @route   GET /api/patients
 * @access  Admin, Receptionist
 */
const getAllPatients = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query, 10, 100);
  const filter = { role: 'patient' };

  if (req.query.isActive !== undefined) {
    filter.isActive = req.query.isActive === 'true';
  }

  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ name: regex }, { phone: regex }, { email: regex }];
  }

  const [patients, total] = await Promise.all([
    User.find(filter)
      .select('-password')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    User.countDocuments(filter),
  ]);

  res.status(200).json({
    success: true,
    data: patients,
    pagination: buildPaginationMeta(total, page, limit),
  });
});

/**
 * @desc    Get single patient details along with appointment history
 * @route   GET /api/patients/:id
 * @access  Admin, Receptionist, Doctor
 */
const getPatientById = asyncHandler(async (req, res) => {
  const patient = await findPatientOrThrow(req.params.id);

  const appointments = await Appointment.find({ patientId: patient._id })
    .populate(APPOINTMENT_DOCTOR_POPULATE)
    .sort({ appointmentDate: -1, createdAt: -1 })
    .lean();

  res.status(200).json({
    success: true,
    data: {
      patient,
      appointments,
    },
  });
});

/**
 * @desc    Quick register a walk-in patient with minimal info (name, phone)
 * @route   POST /api/patients/walk-in
 * @access  Receptionist
 */
const registerWalkIn = asyncHandler(async (req, res, next) => {
  const { name, phone, email, gender, dateOfBirth, address, bloodGroup } = req.body;

  if (!name || !String(name).trim() || !phone || !String(phone).trim()) {
    return next(new ErrorResponse('Patient name and phone number are required', 400));
  }

  const normalizedEmail = email ? String(email).trim().toLowerCase() : null;
  if (normalizedEmail) {
    const existing = await User.findOne({ email: normalizedEmail }).select('_id').lean();
    if (existing) {
      return next(new ErrorResponse('A user with this email already exists', 409));
    }
  }

  const cleanPhone = String(phone).trim();
  const phoneDigits = cleanPhone.replace(/\D/g, '') || 'walkin';
  const syntheticEmail = `walkin.${phoneDigits}.${crypto.randomBytes(4).toString('hex')}@mediqueue.local`;
  const temporaryPassword = `MQ-${crypto.randomBytes(4).toString('hex')}`;

  const patientPayload = {
    name: String(name).trim(),
    phone: cleanPhone,
    email: normalizedEmail || syntheticEmail,
    password: temporaryPassword,
    role: 'patient',
    ...(gender && { gender }),
    ...(dateOfBirth && { dateOfBirth }),
    ...(address && { address: String(address).trim() }),
    ...(bloodGroup && { bloodGroup }),
  };

  const createdPatient = await User.create(patientPayload);
  const patient = createdPatient.toObject();
  delete patient.password;

  res.status(201).json({
    success: true,
    message: 'Walk-in patient registered successfully',
    data: {
      patient,
      temporaryPassword,
    },
  });
});

/**
 * @desc    Get appointment history for a patient
 * @route   GET /api/patients/:id/history
 * @access  Protected (Staff or the patient themselves)
 */
const getPatientHistory = asyncHandler(async (req, res, next) => {
  const isStaff = STAFF_ROLES.includes(req.user.role);
  const isOwnRecord = req.user._id.toString() === req.params.id;

  if (!isStaff && !isOwnRecord) {
    return next(
      new ErrorResponse('Not authorized to view another patient\'s appointment history', 403)
    );
  }

  const patient = await findPatientOrThrow(
    req.params.id,
    'name email phone gender dateOfBirth bloodGroup profileImage'
  );

  const { page, limit, skip } = getPagination(req.query, 10, 100);
  const filter = { patientId: patient._id };

  if (req.query.status) {
    filter.status = req.query.status;
  }

  const [appointments, total] = await Promise.all([
    Appointment.find(filter)
      .populate(APPOINTMENT_DOCTOR_POPULATE)
      .sort({ appointmentDate: -1, createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Appointment.countDocuments(filter),
  ]);

  res.status(200).json({
    success: true,
    data: {
      patient,
      appointments,
    },
    pagination: buildPaginationMeta(total, page, limit),
  });
});

module.exports = {
  getAllPatients,
  getPatientById,
  registerWalkIn,
  getPatientHistory,
};
