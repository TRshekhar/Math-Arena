'use strict';

const { Router } = require('express');
const { z } = require('zod');
const { asyncHandler, ok } = require('../../utils/asyncHandler');
const { validate } = require('../../middleware/validate');
const { requireAuth } = require('../../middleware/auth');
const svc = require('./screen.service');

// Mounted at /api/contests/:id/screen
const router = Router({ mergeParams: true });
router.use(requireAuth);

const params = z.object({ id: z.coerce.number().int().positive() });
const teamName = z.string().trim().min(1).max(30);
const teamNames = z.tuple([teamName, teamName]);

const startBody = z.object({ teamNames: teamNames.optional() }).strict();
const endBody = z
  .object({
    winner: z.string().trim().min(1).max(100).nullable().default(null), // team name, "draw", a player name, or null
    teamNames: teamNames.optional(),
  })
  .strict();

// Current status of the contest (use it to resume after a page reload)
router.get('/', validate({ params }), asyncHandler(async (req, res) => ok(res, await svc.getState(req.user.id, req.params.id))));

// scheduled -> live
router.post(
  '/start',
  validate({ params, body: startBody }),
  asyncHandler(async (req, res) => ok(res, await svc.start(req.user.id, req.params.id, req.body))),
);

// live -> finished, saving the winner
router.post(
  '/end',
  validate({ params, body: endBody }),
  asyncHandler(async (req, res) => ok(res, await svc.end(req.user.id, req.params.id, req.body))),
);

// live -> cancelled
router.post('/cancel', validate({ params }), asyncHandler(async (req, res) => ok(res, await svc.cancel(req.user.id, req.params.id))));

module.exports = router;
