const { validationResult } = require('express-validator');

/**
 * Middleware to run after express-validator check chains.
 * Collects any validation errors and short-circuits with HTTP 400.
 */
const validate = (req, res, next) => {
  const result = validationResult(req);

  if (result.isEmpty()) {
    return next();
  }

  const formattedErrors = result.array().map((err) => ({
    field: err.path || err.param,
    message: err.msg,
  }));

  return res.status(400).json({
    success: false,
    message: formattedErrors[0]?.message || 'Validation failed',
    errors: formattedErrors,
  });
};

module.exports = validate;
