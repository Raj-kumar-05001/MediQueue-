const { Doctor, User } = require('../models');
const { ErrorResponse } = require('../middleware/errorHandler');

/**
 * Escape special regex characters from search input so user queries
 * are treated as literal substrings rather than raw regex patterns.
 */
function escapeSearchPattern(input) {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * @desc    Create a doctor user account and linked Doctor profile
 * @route   POST /api/doctors
 * @access  Private/Admin
 */
const addDoctor = async (req, res, next) => {
  let createdUser = null;

  try {
    const {
      name,
      email,
      phone,
      password,
      specialization,
      qualification,
      experience,
      consultationFee,
      appointmentDuration,
      bio,
      profileImage,
    } = req.body;

    const avatarUrl = req.file ? req.file.path : profileImage;
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';

    if (!name || !normalizedEmail || !password) {
      return next(new ErrorResponse('Name, email, and password are required', 400));
    }

    const existingAccount = await User.findOne({ email: normalizedEmail });
    if (existingAccount) {
      return next(new ErrorResponse('A user with this email already exists', 409));
    }

    createdUser = await User.create({
      name,
      email: normalizedEmail,
      phone,
      password,
      role: 'doctor',
      ...(avatarUrl !== undefined && { profileImage: avatarUrl }),
    });

    const doctorPayload = {
      userId: createdUser._id,
      specialization,
      qualification,
      experience,
      consultationFee,
    };

    if (appointmentDuration !== undefined) {
      doctorPayload.appointmentDuration = appointmentDuration;
    }
    if (bio !== undefined) {
      doctorPayload.bio = bio;
    }
    if (avatarUrl !== undefined) {
      doctorPayload.profileImage = avatarUrl;
    }

    const doctorRecord = await Doctor.create(doctorPayload);

    const populatedDoctor = await Doctor.findById(doctorRecord._id).populate(
      'userId',
      'name email phone role profileImage isActive'
    );

    return res.status(201).json({
      success: true,
      message: 'Doctor added successfully',
      data: populatedDoctor,
    });
  } catch (err) {
    // Roll back the newly created user if Doctor profile creation fails
    if (createdUser && createdUser._id) {
      await User.findByIdAndDelete(createdUser._id).catch(() => {});
    }
    return next(err);
  }
};

/**
 * @desc    List active doctors with pagination and name/specialization search
 * @route   GET /api/doctors
 * @access  Public
 */
const getAllDoctors = async (req, res, next) => {
  try {
    const { search } = req.query;
    const currentPage = Math.max(1, parseInt(req.query.page, 10) || 1);
    const pageSize = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 10));
    const skipCount = (currentPage - 1) * pageSize;

    const queryFilter = { isActive: true };
    const searchTerm = typeof search === 'string' ? search.trim() : '';

    if (searchTerm) {
      const searchRegex = new RegExp(escapeSearchPattern(searchTerm), 'i');

      // Query matching doctor users first so skip/limit and total remain exact
      const matchingUsers = await User.find({
        role: 'doctor',
        name: searchRegex,
      })
        .select('_id')
        .lean();

      const matchedUserIds = matchingUsers.map((account) => account._id);

      queryFilter.$or = [
        { specialization: searchRegex },
        { userId: { $in: matchedUserIds } },
      ];
    }

    const [doctorList, totalDoctors] = await Promise.all([
      Doctor.find(queryFilter)
        .populate('userId', 'name email phone profileImage')
        .sort({ createdAt: -1 })
        .skip(skipCount)
        .limit(pageSize),
      Doctor.countDocuments(queryFilter),
    ]);

    return res.status(200).json({
      success: true,
      count: doctorList.length,
      total: totalDoctors,
      page: currentPage,
      limit: pageSize,
      totalPages: Math.ceil(totalDoctors / pageSize),
      data: doctorList,
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * @desc    Get a single doctor by ID with user info and weekly schedules
 * @route   GET /api/doctors/:id
 * @access  Public
 */
const getDoctorById = async (req, res, next) => {
  try {
    const doctorProfile = await Doctor.findById(req.params.id)
      .populate('userId', 'name email phone profileImage isActive')
      .populate({
        path: 'schedules',
        options: { sort: { dayOfWeek: 1, startTime: 1 } },
      });

    if (!doctorProfile) {
      return next(new ErrorResponse('Doctor not found', 404));
    }

    return res.status(200).json({
      success: true,
      data: doctorProfile,
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * @desc    Update a doctor's profile fields (and linked user name/phone/email if provided)
 * @route   PUT /api/doctors/:id
 * @access  Private/Admin
 */
const updateDoctor = async (req, res, next) => {
  try {
    const existingDoctor = await Doctor.findById(req.params.id);
    if (!existingDoctor) {
      return next(new ErrorResponse('Doctor not found', 404));
    }

    const linkedUser = await User.findById(existingDoctor.userId);
    if (!linkedUser) {
      return next(new ErrorResponse('Linked user account not found', 404));
    }

    const {
      name,
      email,
      phone,
      specialization,
      qualification,
      experience,
      consultationFee,
      appointmentDuration,
      bio,
      profileImage,
      isActive,
    } = req.body;

    const resolvedAvatar = req.file ? req.file.path : profileImage;

    if (email !== undefined) {
      const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
      if (normalizedEmail !== linkedUser.email) {
        const duplicateUser = await User.findOne({
          email: normalizedEmail,
          _id: { $ne: linkedUser._id },
        });
        if (duplicateUser) {
          return next(new ErrorResponse('A user with this email already exists', 409));
        }
        linkedUser.email = normalizedEmail;
      }
    }

    if (name !== undefined) linkedUser.name = name;
    if (phone !== undefined) linkedUser.phone = phone;

    if (specialization !== undefined) existingDoctor.specialization = specialization;
    if (qualification !== undefined) existingDoctor.qualification = qualification;
    if (experience !== undefined) existingDoctor.experience = experience;
    if (consultationFee !== undefined) existingDoctor.consultationFee = consultationFee;
    if (appointmentDuration !== undefined) {
      existingDoctor.appointmentDuration = appointmentDuration;
    }
    if (bio !== undefined) existingDoctor.bio = bio;
    if (resolvedAvatar !== undefined) {
      existingDoctor.profileImage = resolvedAvatar;
      linkedUser.profileImage = resolvedAvatar;
    }
    if (typeof isActive === 'boolean') {
      existingDoctor.isActive = isActive;
      linkedUser.isActive = isActive;
    }

    // Validate both documents before persisting so partial updates are avoided
    await Promise.all([
      linkedUser.isModified() ? linkedUser.validate() : Promise.resolve(),
      existingDoctor.isModified() ? existingDoctor.validate() : Promise.resolve(),
    ]);

    if (linkedUser.isModified()) {
      await linkedUser.save();
    }
    if (existingDoctor.isModified()) {
      await existingDoctor.save();
    }

    const updatedDoctor = await Doctor.findById(existingDoctor._id).populate(
      'userId',
      'name email phone role profileImage isActive'
    );

    return res.status(200).json({
      success: true,
      message: 'Doctor updated successfully',
      data: updatedDoctor,
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * @desc    Activate or deactivate a doctor profile (and linked user account)
 * @route   PATCH /api/doctors/:id/status
 * @access  Private/Admin
 */
const toggleDoctorStatus = async (req, res, next) => {
  try {
    const doctorDoc = await Doctor.findById(req.params.id);
    if (!doctorDoc) {
      return next(new ErrorResponse('Doctor not found', 404));
    }

    const nextStatus =
      typeof req.body?.isActive === 'boolean' ? req.body.isActive : !doctorDoc.isActive;

    doctorDoc.isActive = nextStatus;
    await doctorDoc.save();

    await User.findByIdAndUpdate(doctorDoc.userId, { isActive: nextStatus });

    await doctorDoc.populate('userId', 'name email phone role profileImage isActive');

    return res.status(200).json({
      success: true,
      message: `Doctor ${nextStatus ? 'activated' : 'deactivated'} successfully`,
      data: doctorDoc,
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * @desc    Get the currently authenticated doctor's own profile
 * @route   GET /api/doctors/profile
 * @access  Private/Doctor
 */
const getDoctorProfile = async (req, res, next) => {
  try {
    const ownProfile = await Doctor.findOne({ userId: req.user._id })
      .populate('userId', 'name email phone role profileImage isActive')
      .populate({
        path: 'schedules',
        options: { sort: { dayOfWeek: 1, startTime: 1 } },
      });

    if (!ownProfile) {
      return next(new ErrorResponse('Doctor profile not found', 404));
    }

    return res.status(200).json({
      success: true,
      data: ownProfile,
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * @desc    Allow the authenticated doctor to update bio, consultationFee, or profileImage
 * @route   PUT /api/doctors/profile
 * @access  Private/Doctor
 */
const updateDoctorProfile = async (req, res, next) => {
  try {
    const profileDoc = await Doctor.findOne({ userId: req.user._id });
    if (!profileDoc) {
      return next(new ErrorResponse('Doctor profile not found', 404));
    }

    const { bio, consultationFee, profileImage } = req.body;
    const resolvedImage = req.file ? req.file.path : profileImage;

    const hasUpdates =
      bio !== undefined || consultationFee !== undefined || resolvedImage !== undefined;

    if (!hasUpdates) {
      return next(
        new ErrorResponse(
          'Please provide at least one field to update: bio, consultationFee, or profileImage',
          400
        )
      );
    }

    if (bio !== undefined) {
      profileDoc.bio = bio;
    }
    if (consultationFee !== undefined) {
      profileDoc.consultationFee = consultationFee;
    }
    if (resolvedImage !== undefined) {
      profileDoc.profileImage = resolvedImage;
    }

    await profileDoc.save();

    if (resolvedImage !== undefined) {
      await User.findByIdAndUpdate(req.user._id, { profileImage: resolvedImage });
    }

    await profileDoc.populate('userId', 'name email phone role profileImage isActive');

    return res.status(200).json({
      success: true,
      message: 'Doctor profile updated successfully',
      data: profileDoc,
    });
  } catch (err) {
    return next(err);
  }
};

module.exports = {
  addDoctor,
  getAllDoctors,
  getDoctorById,
  updateDoctor,
  toggleDoctorStatus,
  getDoctorProfile,
  updateDoctorProfile,
};
