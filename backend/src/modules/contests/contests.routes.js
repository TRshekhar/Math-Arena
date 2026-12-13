const { Router } = require('express');
const { z } = require('zod');
const { env } = require('../../config/env');
const { asyncHandler, ok } = require('../../utils/asyncHandler');
const { AppError } = require('../../utils/AppError');
const { validate } = require('../../middleware/validate');
const { requireAuth } = require('../../middleware/auth');
const { manager } = require('../../sockets/contestManager');
const { settingsInput } = require('./settings');
const svc = require('./contests.service');

const idParam = z.object({ id: z.coerce.number().int().positive() });
const pin = z.string().min(env.PIN_MIN_LENGTH).max(env.PIN_MAX_LENGTH);
const title = z.string().trim().min(2).max(100);
const questionIds = z
  .array(z.number().int().positive())
  .min(1)
  .max(env.MAX_QUESTIONS_PER_CONTEST)
  .refine((a) => new Set(a).size === a.length, 'questionIds must be unique');

const createSchema = z.object({
  title,
  contestType: z.enum(['versus', 'test']),
  // multi = live over sockets on many devices (daily quota applies); single = one screen, REST only (unlimited)
  deviceMode: z.enum(['single', 'multi']).default('multi'),
  pin: pin.optional(),
  questionIds: questionIds.optional(),
  settings: settingsInput.default({}),
}).superRefine((v, ctx) => {
  // A multi-device contest needs a PIN and questions. A single-screen contest keeps neither (they are ignored).
  if (v.deviceMode === 'multi') {
    if (!v.pin) ctx.addIssue({ code: 'custom', path: ['pin'], message: 'Required for multi-device contests' });
    if (!v.questionIds) ctx.addIssue({ code: 'custom', path: ['questionIds'], message: 'Required for multi-device contests' });
  }
});
const updateSchema = z.object({ title, pin, questionIds, settings: settingsInput }).partial().strict();
const duplicateSchema = z.object({ title: title.optional(), pin: pin.optional() });
const listSchema = z.object({
  status: z.enum(['scheduled', 'live', 'finished', 'cancelled']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

// A contest that is open in memory (lobby/live) must be changed through the socket, not REST.
const assertNotOpen = (id) => {
  if (manager.getById(id)) {
    throw new AppError(409, 'This contest is open. Change it from the live panel (admin:updateSettings).', 'CONTEST_OPEN');
  }
};

// ---------------------------------------------------------------- protected
const router = Router();
router.use(requireAuth);

router.get(
  '/',
  validate({ query: listSchema }),
  asyncHandler(async (req, res) => ok(res, await svc.listContests(req.user.id, req.query))),
);

router.post(
  '/',
  validate({ body: createSchema }),
  asyncHandler(async (req, res) => ok(res, await svc.createContest(req.user.id, req.body), 201)),
);

router.get(
  '/:id',
  validate({ params: idParam }),
  asyncHandler(async (req, res) => {
    const contest = await svc.getContest(req.user.id, req.params.id);
    ok(res, { ...contest, isOpen: Boolean(manager.getById(req.params.id)) });
  }),
);

router.patch(
  '/:id',
  validate({ params: idParam, body: updateSchema }),
  asyncHandler(async (req, res) => {
    assertNotOpen(req.params.id);
    ok(res, await svc.updateContest(req.user.id, req.params.id, req.body));
  }),
);

router.delete(
  '/:id',
  validate({ params: idParam }),
  asyncHandler(async (req, res) => {
    assertNotOpen(req.params.id);
    await svc.cancelContest(req.user.id, req.params.id);
    ok(res, { message: 'Contest cancelled' });
  }),
);

// "Start new parallel contest": clone questions + settings with a new join code
router.post(
  '/:id/duplicate',
  validate({ params: idParam, body: duplicateSchema }),
  asyncHandler(async (req, res) => ok(res, await svc.duplicateContest(req.user.id, req.params.id, req.body), 201)),
);

// ------------------------------------------------------------------- public
/** Used by the static join page to show the contest title before the player types anything. */
const publicRouter = Router();

publicRouter.get(
  '/:code',
  validate({ params: z.object({ code: z.string().trim().min(3).max(20) }) }),
  asyncHandler(async (req, res) => {
    const contest = manager.getByCode(req.params.code.toUpperCase());
    if (!contest) throw new AppError(404, 'Contest not found or not open yet', 'NOT_FOUND');
    ok(res, { status: contest.status, joinOpen: contest.joinOpen, ...contest.publicInfo() });
  }),
);

module.exports = router;
module.exports.publicRouter = publicRouter;
