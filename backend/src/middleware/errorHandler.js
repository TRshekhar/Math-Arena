const { AppError } = require('../utils/AppError');
const { normalizeError } = require('../utils/normalizeError');

const notFound = (req, _res, next) =>
  next(new AppError(404, `Route not found: ${req.method} ${req.originalUrl}`, 'NOT_FOUND'));

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, _next) {
  const { status, code, message, details } = normalizeError(err);
  if (status >= 500) console.error(`[error] ${req.method} ${req.originalUrl}`, err);
  res.status(status).json({ success: false, error: { code, message, details } });
}

module.exports = { notFound, errorHandler };
