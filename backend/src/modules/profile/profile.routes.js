const { Router } = require('express');
const { z } = require('zod');
const { env } = require('../../config/env');
const { asyncHandler, ok } = require('../../utils/asyncHandler');
const { validate } = require('../../middleware/validate');
const { requireAuth } = require('../../middleware/auth');
const profile = require('./profile.service');

const router = Router();
router.use(requireAuth);

router.get('/', asyncHandler(async (req, res) => ok(res, await profile.getProfile(req.user.id))));

router.patch(
  '/',
  validate({
    body: z
      .object({
        name: z.string().trim().min(2).max(100),
        avatarUrl: z.string().trim().url().max(500).nullable(),
        email: z.string().trim().toLowerCase().email().max(254),
        currentPassword: z.string().max(72),
      })
      .partial()
      .strict(),
  }),
  asyncHandler(async (req, res) => ok(res, await profile.updateProfile(req.user.id, req.body))),
);

router.post(
  '/password',
  validate({
    body: z.object({
      currentPassword: z.string().max(72).optional(),
      newPassword: z.string().min(env.PASSWORD_MIN_LENGTH).max(72),
    }),
  }),
  asyncHandler(async (req, res) => ok(res, await profile.changePassword(req.user.id, req.body))),
);

module.exports = router;
