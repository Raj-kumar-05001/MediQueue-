const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { ErrorResponse } = require('./errorHandler');

/**
 * Protect routes - verifies JWT from Authorization Bearer header
 * and attaches the authenticated user to req.user.
 */
const protect = async (req, res, next) => {
  let token;

  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith('Bearer ')
  ) {
    token = req.headers.authorization.split(' ')[1];
  }

  if (!token) {
    return next(
      new ErrorResponse('Not authorized to access this route. Token missing.', 401)
    );
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    const user = await User.findById(decoded.id).select('-password');
    if (!user) {
      return next(
        new ErrorResponse('The user belonging to this token no longer exists.', 401)
      );
    }

    if (!user.isActive) {
      return next(
        new ErrorResponse('Your account has been deactivated. Please contact admin.', 403)
      );
    }

    req.user = user;
    next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return next(new ErrorResponse('Session expired. Please log in again.', 401));
    }
    if (error.name === 'JsonWebTokenError') {
      return next(new ErrorResponse('Invalid authentication token.', 401));
    }
    return next(new ErrorResponse('Not authorized to access this route.', 401));
  }
};

/**
 * Restrict route access to specific user roles.
 * Usage: router.post('/...', protect, authorize('admin', 'receptionist'), handler)
 */
function authorize(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return next(new ErrorResponse('Authentication required before role check.', 401));
    }

    if (!roles.includes(req.user.role)) {
      return next(
        new ErrorResponse(
          `Role '${req.user.role}' is not authorized to perform this action`,
          403
        )
      );
    }

    next();
  };
}

module.exports = {
  protect,
  authorize,
};
