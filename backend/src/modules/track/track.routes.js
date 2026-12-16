'use strict';

const { Router } = require('express');
const rateLimit = require('express-rate-limit');
const { z } = require('zod');
const { env } = require('../../config/env');
const { asyncHandler } = require('../../utils/asyncHandler');
const { validate } = require('../../middleware/validate');
const { recordEvents } = require('./events');

/**
 * POST /api/track  (public, no login)
 *   { "events": [ { "event": "visit", "visitorId": "k3j2h4g5f6d7", "source": "instagram" }, ... ] }
 *   or a single event object.
 *
 * Only the top of the funnel can be sent from the browser: `visit` and `signup_started`.
 * `signup_done` and `first_contest_created` are recorded by the server itself when they really happen,
 * so nobody can fake a conversion.
 */
const limiter = rateLimit({
  windowMs: 60_000,
  limit: env.TRACK_RATE_LIMIT_PER_MINUTE,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { success: false, error: { code: 'RATE_LIMITED', message: 'Too many events, please slow down' } },
});

const one = z.object({
  event: z.enum(['visit', 'signup_started']),
  visitorId: z.string().regex(/^[A-Za-z0-9_-]{8,64}$/),
  source: z.string().max(100).optional(),
}).strict();

const body = z.preprocess(
  (v) => (v && typeof v === 'object' && !Array.isArray(v) && 'event' in v ? { events: [v] } : v),
  z.object({ events: z.array(one).min(1).max(env.TRACK_MAX_BATCH) }).strict(),
);

const router = Router();

router.post(
  '/',
  limiter,
  validate({ body }),
  asyncHandler(async (req, res) => {
    const accepted = await recordEvents(req.body.events);
    res.status(202).json({ success: true, data: { accepted } });
  }),
);

module.exports = router;
