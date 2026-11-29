const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Doctor = require('../models/Doctor');
const { ErrorResponse } = require('../middleware/errorHandler');

/**
 * Generate a signed JWT for an authenticated user.
 */
const generateToken = (user) => {
  if (!process.env.JWT_SECRET) {
    throw new ErrorResponse('Server authentication configuration is missing (JWT_SECRET).', 500);
  }

  return jwt.sign(
    { id: user._id, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRE || '7d' }
  );
};

/**
 * Strip sensitive fields (like password hash) before sending user data in responses.
 */
const formatUserResponse = (user) => {
  const userObj = typeof user.toObject === 'function' ? user.toObject() : { ...user };
  delete userObj.password;
  return userObj;
};

/**
 * @desc    Register a new patient account
 * @route   POST /api/auth/register
 * @access  Public
 */
const register = async (req, res, next) => {
  try {
    const {
      name,
      email,
      phone,
      password,
      dateOfBirth,
      gender,
      address,
      bloodGroup,
    } = req.body;

    if (!name || !email || !phone || !password) {
      return next(
        new ErrorResponse('Please provide your name, email, phone number, and password.', 400)
      );
    }

    if (typeof password !== 'string' || password.length < 6) {
      return next(new ErrorResponse('Password must be at least 6 characters long.', 400));
    }

    const normalizedEmail = email.trim().toLowerCase();

    // Check if an account already exists with this email
    const existingUser = await User.findOne({ email: normalizedEmail });
    if (existingUser) {
      return next(
        new ErrorResponse('An account with this email address already exists.', 409)
      );
    }

    // Build user payload explicitly so public signup always creates a patient
    const userPayload = {
      name: name.trim(),
      email: normalizedEmail,
      phone: phone.trim(),
      password,
      role: 'patient',
    };

    if (dateOfBirth) userPayload.dateOfBirth = dateOfBirth;
    if (gender) userPayload.gender = gender;
    if (address) userPayload.address = address.trim();
    if (bloodGroup) userPayload.bloodGroup = bloodGroup;

    // Password hashing happens automatically in User model pre-save hook
    const user = await User.create(userPayload);
    const token = generateToken(user);

    return res.status(201).json({
      success: true,
      message: 'Registration successful. Welcome to MediQueue!',
      data: {
        user: formatUserResponse(user),
        token,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Authenticate user and return JWT token
 * @route   POST /api/auth/login
 * @access  Public
 */
const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return next(new ErrorResponse('Please provide both email and password.', 400));
    }

    const normalizedEmail = email.trim().toLowerCase();

    // Password has select: false in User schema, so include it explicitly for verification
    const user = await User.findOne({ email: normalizedEmail }).select('+password');
    if (!user) {
      return next(new ErrorResponse('Invalid email or password.', 401));
    }

    const isPasswordValid = await user.matchPassword(password);
    if (!isPasswordValid) {
      return next(new ErrorResponse('Invalid email or password.', 401));
    }

    if (!user.isActive) {
      return next(
        new ErrorResponse('Your account has been deactivated. Please contact admin.', 403)
      );
    }

    const token = generateToken(user);
    const responseData = {
      user: formatUserResponse(user),
      token,
    };

    // Include linked doctor profile if the user is a doctor
    if (user.role === 'doctor') {
      const doctorProfile = await Doctor.findOne({ userId: user._id });
      if (doctorProfile) {
        responseData.doctorProfile = doctorProfile;
      }
    }

    return res.status(200).json({
      success: true,
      message: 'Logged in successfully.',
      data: responseData,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get current authenticated user's profile
 * @route   GET /api/auth/profile
 * @access  Private
 */
const getProfile = async (req, res, next) => {
  try {
    if (!req.user) {
      return next(new ErrorResponse('User profile not found.', 404));
    }

    const responseData = {
      user: formatUserResponse(req.user),
    };

    if (req.user.role === 'doctor') {
      const doctorProfile = await Doctor.findOne({ userId: req.user._id });
      if (doctorProfile) {
        responseData.doctorProfile = doctorProfile;
      }
    }

    return res.status(200).json({
      success: true,
      message: 'Profile retrieved successfully.',
      data: responseData,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Update current authenticated user's profile
 * @route   PUT /api/auth/profile
 * @access  Private
 */
const updateProfile = async (req, res, next) => {
  try {
    const allowedFields = ['name', 'phone', 'dateOfBirth', 'gender', 'address', 'bloodGroup'];
    let setUpdates = {};
    let unsetUpdates = {};

    // Whitelist allowed fields only so email, role, or password cannot be modified here
    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        const value = req.body[field];

        if ((value === '' || value === null) && ['dateOfBirth', 'gender', 'bloodGroup'].includes(field)) {
          unsetUpdates[field] = 1;
        } else if (value === null && ['phone', 'address'].includes(field)) {
          setUpdates[field] = '';
        } else if (typeof value === 'string' && ['name', 'phone', 'address'].includes(field)) {
          setUpdates[field] = value.trim();
        } else {
          setUpdates[field] = value;
        }
      }
    }

    if (Object.keys(setUpdates).length === 0 && Object.keys(unsetUpdates).length === 0) {
      return next(
        new ErrorResponse(
          'Please provide at least one valid profile field to update. Email and role cannot be changed.',
          400
        )
      );
    }

    const updateQuery = {};
    if (Object.keys(setUpdates).length > 0) updateQuery.$set = setUpdates;
    if (Object.keys(unsetUpdates).length > 0) updateQuery.$unset = unsetUpdates;

    const updatedUser = await User.findByIdAndUpdate(req.user._id, updateQuery, {
      new: true,
      runValidators: true,
    }).select('-password');

    if (!updatedUser) {
      return next(new ErrorResponse('User account not found.', 404));
    }

    return res.status(200).json({
      success: true,
      message: 'Profile updated successfully.',
      data: {
        user: formatUserResponse(updatedUser),
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Change password for current authenticated user
 * @route   PUT /api/auth/change-password
 * @access  Private
 */
const changePassword = async (req, res, next) => {
  try {
    const currentPassword = req.body.currentPassword || req.body.oldPassword;
    const { newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return next(
        new ErrorResponse('Please provide both your current password and a new password.', 400)
      );
    }

    if (typeof newPassword !== 'string' || newPassword.length < 6) {
      return next(
        new ErrorResponse('New password must be at least 6 characters long.', 400)
      );
    }

    const user = await User.findById(req.user._id).select('+password');
    if (!user) {
      return next(new ErrorResponse('User account not found.', 404));
    }

    const isCurrentPasswordValid = await user.matchPassword(currentPassword);
    if (!isCurrentPasswordValid) {
      return next(new ErrorResponse('Your current password is incorrect.', 400));
    }

    if (newPassword === currentPassword) {
      return next(
        new ErrorResponse('New password must be different from your current password.', 400)
      );
    }

    // Assign directly and call save() so the pre-save hook hashes the new password
    user.password = newPassword;
    await user.save();

    return res.status(200).json({
      success: true,
      message: 'Password changed successfully.',
      data: {},
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Create a doctor or receptionist staff account (Admin only)
 * @route   POST /api/auth/create-staff
 * @access  Private (Admin)
 */
const createStaffAccount = async (req, res, next) => {
  let createdUser = null;

  try {
    const {
      name,
      email,
      phone,
      password,
      role,
      dateOfBirth,
      gender,
      address,
      bloodGroup,
    } = req.body;

    if (!name || !email || !password || !role) {
      return next(
        new ErrorResponse('Please provide name, email, password, and role.', 400)
      );
    }

    if (!['doctor', 'receptionist'].includes(role)) {
      return next(
        new ErrorResponse("Staff role must be either 'doctor' or 'receptionist'.", 400)
      );
    }

    if (typeof password !== 'string' || password.length < 6) {
      return next(new ErrorResponse('Password must be at least 6 characters long.', 400));
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existingUser = await User.findOne({ email: normalizedEmail });
    if (existingUser) {
      return next(
        new ErrorResponse('An account with this email address already exists.', 409)
      );
    }

    // Support creating the Doctor profile immediately if doctor details are provided
    const doctorInput = req.body.doctorProfile || req.body;
    const hasDoctorDetails =
      role === 'doctor' &&
      (doctorInput.specialization !== undefined ||
        doctorInput.qualification !== undefined ||
        doctorInput.experience !== undefined ||
        doctorInput.consultationFee !== undefined);

    if (hasDoctorDetails) {
      const missingFields = [];
      if (!doctorInput.specialization || !String(doctorInput.specialization).trim()) {
        missingFields.push('specialization');
      }
      if (!doctorInput.qualification || !String(doctorInput.qualification).trim()) {
        missingFields.push('qualification');
      }
      if (
        doctorInput.experience === undefined ||
        doctorInput.experience === null ||
        doctorInput.experience === ''
      ) {
        missingFields.push('experience');
      }
      if (
        doctorInput.consultationFee === undefined ||
        doctorInput.consultationFee === null ||
        doctorInput.consultationFee === ''
      ) {
        missingFields.push('consultationFee');
      }

      if (missingFields.length > 0) {
        return next(
          new ErrorResponse(
            `Please provide all required doctor details: ${missingFields.join(', ')}.`,
            400
          )
        );
      }
    }

    const userPayload = {
      name: name.trim(),
      email: normalizedEmail,
      password,
      role,
    };

    if (phone) userPayload.phone = phone.trim();
    if (dateOfBirth) userPayload.dateOfBirth = dateOfBirth;
    if (gender) userPayload.gender = gender;
    if (address) userPayload.address = address.trim();
    if (bloodGroup) userPayload.bloodGroup = bloodGroup;

    createdUser = await User.create(userPayload);

    let doctorProfile = null;
    if (hasDoctorDetails) {
      const doctorPayload = {
        userId: createdUser._id,
        specialization: String(doctorInput.specialization).trim(),
        qualification: String(doctorInput.qualification).trim(),
        experience: Number(doctorInput.experience),
        consultationFee: Number(doctorInput.consultationFee),
      };

      if (
        doctorInput.appointmentDuration !== undefined &&
        doctorInput.appointmentDuration !== null &&
        doctorInput.appointmentDuration !== ''
      ) {
        doctorPayload.appointmentDuration = Number(doctorInput.appointmentDuration);
      }
      if (typeof doctorInput.bio === 'string' && doctorInput.bio.trim()) {
        doctorPayload.bio = doctorInput.bio.trim();
      }
      if (typeof doctorInput.profileImage === 'string' && doctorInput.profileImage.trim()) {
        doctorPayload.profileImage = doctorInput.profileImage.trim();
      }

      doctorProfile = await Doctor.create(doctorPayload);
    }

    const responseData = {
      user: formatUserResponse(createdUser),
    };

    if (doctorProfile) {
      responseData.doctorProfile = doctorProfile;
    }

    const roleLabel = role === 'doctor' ? 'Doctor' : 'Receptionist';

    return res.status(201).json({
      success: true,
      message: `${roleLabel} account created successfully.`,
      data: responseData,
    });
  } catch (error) {
    // Roll back created User if linked Doctor creation fails
    if (createdUser && createdUser._id) {
      await User.findByIdAndDelete(createdUser._id).catch(() => {});
    }
    next(error);
  }
};

module.exports = {
  register,
  login,
  getProfile,
  updateProfile,
  changePassword,
  createStaffAccount,
};
