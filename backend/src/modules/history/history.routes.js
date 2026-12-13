const { Router } = require('express');
const { z } = require('zod');
const { asyncHandler, ok } = require('../../utils/asyncHandler');
const { validate } = require('../../middleware/validate');
const { requireAuth } = require('../../middleware/auth');
const svc = require('./history.service');

const router = Router();
router.use(requireAuth);

const idParam = z.object({ id: z.coerce.number().int().positive() });

router.get(
  '/',
  validate({
    query: z.object({
      status: z.enum(['live', 'finished', 'cancelled']).optional(),
      page: z.coerce.number().int().min(1).default(1),
      limit: z.coerce.number().int().min(1).max(100).default(20),
    }),
  }),
  asyncHandler(async (req, res) => ok(res, await svc.listHistory(req.user.id, req.query))),
);

router.get(
  '/:id',
  validate({ params: idParam }),
  asyncHandler(async (req, res) => ok(res, await svc.getHistory(req.user.id, req.params.id))),
);

router.get(
  '/:id/answers',
  validate({
    params: idParam,
    query: z.object({ participantId: z.coerce.number().int().positive().optional() }),
  }),
  asyncHandler(async (req, res) =>
    ok(res, await svc.listAnswers(req.user.id, req.params.id, req.query.participantId)),
  ),
);

module.exports = router;
