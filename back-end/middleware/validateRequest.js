
const { validationResult } = require("express-validator");

// Shared middleware to handle request validation errors
const validateRequest = (req, res, next) => {
  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    const fieldErrors = errors.array().map((error) => ({
      field: error.path,
      message: error.msg,
    }));

    return res.status(400).json({
      error: fieldErrors[0].message,
      errors: fieldErrors,
    });
  }

  next();
};

module.exports = validateRequest;