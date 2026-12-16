const { Router } = require('express');
const { z } = require('zod');
const { env } = require('../../config/env');
const { asyncHandler, ok } = require('../../utils/asyncHandler');
const { validate } = require('../../middleware/validate');
const { requireAuth } = require('../../middleware/auth');
const auth = require('./auth.service');

const email = z.string().trim().toLowerCase().email().max(254);
const password = z.string().min(env.PASSWORD_MIN_LENGTH).max(72);

// Optional marketing source sent with sign-up: utm_source (or utmSource).
const utm = { utm_source: z.string().max(100).optional(), utmSource: z.string().max(100).optional() };
const sourceOf = (b) => b.utm_source ?? b.utmSource;

const router = Router();

router.post(
  '/signup',
  validate({ body: z.object({ name: z.string().trim().min(2).max(100), email, password, ...utm }) }),
  asyncHandler(async (req, res) => ok(res, await auth.signup({ ...req.body, utmSource: sourceOf(req.body) }), 201)),
);

router.post(
  '/login',
  validate({ body: z.object({ email, password: z.string().min(1).max(72) }) }),
  asyncHandler(async (req, res) => ok(res, await auth.login(req.body))),
);

router.post(
  '/refresh',
  validate({ body: z.object({ refreshToken: z.string().min(10) }) }),
  asyncHandler(async (req, res) => ok(res, await auth.refresh(req.body.refreshToken))),
);

router.post(
  '/forgot-password',
  validate({ body: z.object({ email }) }),
  asyncHandler(async (req, res) => {
    await auth.forgotPassword(req.body.email);
    ok(res, { message: 'If that email is registered, a reset link has been sent.' });
  }),
);

router.post(
  '/reset-password',
  validate({ body: z.object({ token: z.string().min(10).max(200), password }) }),
  asyncHandler(async (req, res) => {
    await auth.resetPassword(req.body);
    ok(res, { message: 'Password updated. Please log in again.' });
  }),
);

router.post(
  '/google',
  validate({ body: z.object({ idToken: z.string().min(20), ...utm }) }),
  asyncHandler(async (req, res) => ok(res, await auth.googleLogin(req.body.idToken, sourceOf(req.body)))),
);

router.post(
  '/logout-all',
  requireAuth,
  asyncHandler(async (req, res) => {
    await auth.logoutAll(req.user.id);
    ok(res, { message: 'All sessions have been signed out.' });
  }),
);

module.exports = router;
