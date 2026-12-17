const rateLimit = require('express-rate-limit');
const { env } = require('../config/env');

const base = {
  windowMs: env.RATE_LIMIT_WINDOW_MS,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { success: false, error: { code: 'RATE_LIMITED', message: 'Too many requests, please slow down' } },
};

const apiLimiter = rateLimit({ ...base, limit: env.RATE_LIMIT_MAX });
const authLimiter = rateLimit({ ...base, limit: env.AUTH_RATE_LIMIT_MAX });

// Uploads are counted per logged-in user (the route is behind requireAuth).
const imageUploadLimiter = rateLimit({
  ...base,
  windowMs: 60 * 1000,
  limit: env.IMAGE_UPLOAD_RATE_LIMIT_PER_MINUTE,
  keyGenerator: (req) => `u${req.user.id}`,
});

module.exports = { apiLimiter, authLimiter, imageUploadLimiter };
