const { AppError } = require('../utils/AppError');
const { verifyAccessToken } = require('../utils/tokens');

/** Protects a route: needs `Authorization: Bearer <access token>`. Sets req.user = { id, email }. */
function requireAuth(req, _res, next) {
  const [scheme, token] = (req.headers.authorization || '').split(' ');
  if (scheme !== 'Bearer' || !token) return next(new AppError(401, 'Authentication required', 'UNAUTHORIZED'));
  try {
    req.user = verifyAccessToken(token);
    return next();
  } catch (err) {
    const expired = err.name === 'TokenExpiredError';
    return next(new AppError(401, expired ? 'Token expired' : 'Invalid token', expired ? 'TOKEN_EXPIRED' : 'INVALID_TOKEN'));
  }
}

module.exports = { requireAuth };
