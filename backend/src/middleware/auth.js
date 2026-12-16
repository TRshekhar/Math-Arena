const { AppError } = require('../utils/AppError');
const { query } = require('../db/pool');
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

// Role lookups are cached for a short time so admin pages do not add a query to every call.
const roleCache = new Map(); // userId -> { role, until }
const ROLE_CACHE_MS = 30_000;

/** Use after requireAuth. Lets only users with role = 'super_admin' through (checked in the database, not in the token). */
async function requireSuperAdmin(req, _res, next) {
  try {
    const id = req.user.id;
    let hit = roleCache.get(id);
    if (!hit || hit.until < Date.now()) {
      const { rows } = await query('SELECT role FROM users WHERE user_id = $1', [id]);
      hit = { role: rows[0]?.role ?? null, until: Date.now() + ROLE_CACHE_MS };
      roleCache.set(id, hit);
      if (roleCache.size > 500) roleCache.delete(roleCache.keys().next().value);
    }
    if (hit.role !== 'super_admin') return next(new AppError(403, 'Super admin access only', 'FORBIDDEN'));
    return next();
  } catch (err) {
    return next(err);
  }
}

module.exports = { requireAuth, requireSuperAdmin };
