const { Router } = require('express');
const multer = require('multer');
const { z } = require('zod');
const { env } = require('../../config/env');
const { asyncHandler, ok } = require('../../utils/asyncHandler');
const { AppError } = require('../../utils/AppError');
const { validate } = require('../../middleware/validate');
const { imageUploadLimiter } = require('../../middleware/rateLimit');
const svc = require('./images.service');

// Mounted at /api/questions/images (after requireAuth), before /api/questions/:id.
const router = Router();

const receive = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.QUESTION_IMAGE_MAX_BYTES, files: 1, fields: 0, parts: 2 },
}).single('image');

const upload = (req, res, next) =>
  receive(req, res, (err) => {
    if (!err) return next();
    if (err.code === 'LIMIT_FILE_SIZE') {
      return next(new AppError(413, `Image is larger than ${Math.round(env.QUESTION_IMAGE_MAX_BYTES / 1048576 * 10) / 10} MB`, 'IMAGE_TOO_LARGE'));
    }
    if (err instanceof multer.MulterError) return next(new AppError(400, 'Send one picture in the "image" field', 'BAD_UPLOAD'));
    return next(err);
  });

// multipart/form-data, field "image"
router.post(
  '/',
  imageUploadLimiter,
  upload,
  asyncHandler(async (req, res) => ok(res, await svc.uploadImage(req.user.id, req.file), 201)),
);

router.get('/usage', asyncHandler(async (req, res) => ok(res, await svc.usage(req.user.id))));

router.delete(
  '/:imageId',
  validate({ params: z.object({ imageId: z.coerce.number().int().positive() }) }),
  asyncHandler(async (req, res) => {
    await svc.deleteImage(req.user.id, req.params.imageId);
    ok(res, { message: 'Image deleted' });
  }),
);

module.exports = router;
