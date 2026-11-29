class ErrorResponse extends Error {
  constructor(message, statusCode, errors = null) {
    super(message);
    this.statusCode = statusCode;
    this.errors = errors;
    Error.captureStackTrace(this, this.constructor);
  }
}

/**
 * Central Express error handling middleware.
 * Normalizes Mongoose, JWT, Multer, and custom ErrorResponse errors into
 * a consistent { success: false, message, errors } JSON response.
 */
const errorHandler = (err, req, res, next) => {
  let statusCode = err.statusCode || 500;
  let message = err.message || 'Internal server error';
  let errors = err.errors || null;

  if (process.env.NODE_ENV !== 'production') {
    console.error(`[Error] ${req.method} ${req.originalUrl}:`, err);
  } else {
    console.error(`[Error] ${statusCode} - ${message}`);
  }

  // Invalid MongoDB ObjectId (e.g. /api/doctors/not-an-id)
  if (err.name === 'CastError') {
    statusCode = 400;
    message = `Invalid value '${err.value}' for field '${err.path}'`;
    errors = [{ field: err.path, message }];
  }

  // MongoDB duplicate key error (E11000)
  if (err.code === 11000) {
    statusCode = 409;
    const duplicateFields = Object.keys(err.keyValue || {});
    const fieldLabel = duplicateFields.length ? duplicateFields.join(', ') : 'field';
    message = `Duplicate value entered for ${fieldLabel}. Please use another value.`;
    errors = duplicateFields.map((field) => ({
      field,
      message: `${field} '${err.keyValue[field]}' already exists`,
    }));
  }

  // Mongoose schema validation error
  if (err.name === 'ValidationError') {
    statusCode = 400;
    const validationErrors = Object.values(err.errors).map((item) => ({
      field: item.path,
      message: item.message,
    }));
    message = validationErrors.map((e) => e.message).join('. ') || 'Validation error';
    errors = validationErrors;
  }

  // JWT errors that might bubble up directly
  if (err.name === 'JsonWebTokenError') {
    statusCode = 401;
    message = 'Invalid authentication token';
  }

  if (err.name === 'TokenExpiredError') {
    statusCode = 401;
    message = 'Authentication token has expired';
  }

  // Multer file upload errors
  if (err.name === 'MulterError') {
    statusCode = 400;
    message =
      err.code === 'LIMIT_FILE_SIZE'
        ? 'Uploaded file exceeds the maximum allowed size limit'
        : err.message;
  }

  res.status(statusCode).json({
    success: false,
    message,
    errors,
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack }),
  });
};

module.exports = {
  ErrorResponse,
  errorHandler,
};
