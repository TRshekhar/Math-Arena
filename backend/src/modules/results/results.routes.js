const { Router } = require('express');
const { asyncHandler, ok } = require('../../utils/asyncHandler');
const { AppError } = require('../../utils/AppError');
const { verifyResultsToken } = require('../../utils/tokens');
const { buildResults } = require('./results.service');

const router = Router();

/** Public, but only reachable with the signed link handed out when a contest ends. */
router.get(
  '/:token',
  asyncHandler(async (req, res) => {
    let cid;
    try {
      ({ cid } = verifyResultsToken(req.params.token));
    } catch {
      throw new AppError(401, 'This results link is invalid or has expired', 'INVALID_RESULTS_LINK');
    }
    const results = await buildResults(cid);
    if (!results) throw new AppError(404, 'Results not found', 'NOT_FOUND');
    ok(res, results);
  }),
);

module.exports = router;
