const { AppError } = require('../utils/AppError');
const { normalizeError } = require('../utils/normalizeError');
const metrics = require('../metrics');

const notFound = (req, _res, next) =>
  next(new AppError(404, `Route not found: ${req.method} ${req.originalUrl}`, 'NOT_FOUND'));

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, _next) {
  const { status, code, message, details } = normalizeError(err);
  if (status >= 500) console.error(`[error] ${req.method} ${req.originalUrl}`, err);
  if (status !== 404) {
    metrics.recordError({ source: 'http', status, code, route: `${req.method} ${metrics.routeOf(req)}`, message });
  }
  res.status(status).json({ success: false, error: { code, message, details } });
}

module.exports = { notFound, errorHandler };
