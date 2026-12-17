const { Router } = require('express');
const { z } = require('zod');
const { asyncHandler, ok } = require('../../utils/asyncHandler');
const { validate } = require('../../middleware/validate');
const { requireAuth } = require('../../middleware/auth');
const svc = require('./questions.service');
const imagesRoutes = require('../images/images.routes');

const router = Router();
router.use(requireAuth);

// Picture upload, usage and delete. Must be declared before '/:id'
router.use('/images', imagesRoutes);

const idParam = z.object({ id: z.coerce.number().int().positive() });

router.get(
  '/',
  validate({ query: svc.listQuerySchema }),
  asyncHandler(async (req, res) => ok(res, await svc.listActive(req.user.id, req.query))),
);

// Must be declared before '/:id'
router.get(
  '/deleted',
  validate({ query: svc.listQuerySchema }),
  asyncHandler(async (req, res) => ok(res, await svc.listDeleted(req.user.id, req.query))),
);

router.post(
  '/',
  validate({ body: svc.createQuestionSchema }),
  asyncHandler(async (req, res) => ok(res, await svc.createQuestion(req.user.id, req.body), 201)),
);

router.get(
  '/:id',
  validate({ params: idParam }),
  asyncHandler(async (req, res) => ok(res, await svc.getQuestion(req.user.id, req.params.id))),
);

router.patch(
  '/:id',
  validate({ params: idParam, body: svc.updateQuestionSchema }),
  asyncHandler(async (req, res) => ok(res, await svc.updateQuestion(req.user.id, req.params.id, req.body))),
);

// Soft delete (frees a quota slot, can be restored)
router.delete(
  '/:id',
  validate({ params: idParam }),
  asyncHandler(async (req, res) => {
    await svc.softDelete(req.user.id, req.params.id);
    ok(res, { message: 'Question deleted' });
  }),
);

router.post(
  '/:id/restore',
  validate({ params: idParam }),
  asyncHandler(async (req, res) => ok(res, await svc.restore(req.user.id, req.params.id))),
);

// Permanent delete of an already soft-deleted question
router.delete(
  '/:id/permanent',
  validate({ params: idParam }),
  asyncHandler(async (req, res) => {
    await svc.hardDelete(req.user.id, req.params.id);
    ok(res, { message: 'Question permanently deleted' });
  }),
);

module.exports = router;
