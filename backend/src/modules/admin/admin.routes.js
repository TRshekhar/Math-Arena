'use strict';

const { Router } = require('express');
const { z } = require('zod');
const { env } = require('../../config/env');
const { AppError } = require('../../utils/AppError');
const { asyncHandler, ok } = require('../../utils/asyncHandler');
const { validate } = require('../../middleware/validate');
const { requireAuth, requireSuperAdmin } = require('../../middleware/auth');
const { cached } = require('./admin.db');
const svc = require('./admin.service');

const DAY_MS = 86_400_000;
const MAX_DAYS = 366;
const DEFAULT_DAYS = 30;

const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');
const rangeShape = { from: dateStr.optional(), to: dateStr.optional() };

const parseDay = (s) => {
  const d = new Date(`${s}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s) throw new AppError(400, `${s} is not a real date`, 'VALIDATION');
  return d;
};
const fmt = (d) => d.toISOString().slice(0, 10);
const todayInZone = () => new Date().toLocaleDateString('en-CA', { timeZone: env.REPORT_TIMEZONE }); // YYYY-MM-DD

/** from/to default to the last 30 days (today included, in REPORT_TIMEZONE). */
function resolveRange({ from, to }) {
  const end = parseDay(to ?? todayInZone());
  const start = from ? parseDay(from) : new Date(end.getTime() - (DEFAULT_DAYS - 1) * DAY_MS);
  if (start > end) throw new AppError(400, '"from" must not be after "to"', 'VALIDATION');
  if ((end - start) / DAY_MS + 1 > MAX_DAYS) throw new AppError(400, `The range can be at most ${MAX_DAYS} days`, 'VALIDATION');
  return { from: fmt(start), to: fmt(end) };
}

/**
 * All routes sit under /api/admin and need a super admin. Reports are cached ADMIN_CACHE_SECONDS;
 * `liveStats()` returns what is open right now: { connectedSockets, contests: [...] } (from memory).
 */
function createAdminRouter({ liveStats = () => ({ connectedSockets: 0, contests: [] }) } = {}) {
  const router = Router();
  router.use(requireAuth, requireSuperAdmin);

  /** Declares a cached report endpoint. */
  const report = (path, extraShape, build) => {
    router.get(
      path,
      validate({ query: z.object({ ...rangeShape, ...extraShape }) }),
      asyncHandler(async (req, res) => {
        const range = resolveRange(req.query);
        const extra = { ...req.query };
        delete extra.from; delete extra.to;
        const key = `${req.path}|${range.from}|${range.to}|${JSON.stringify(extra)}`;
        const { value, hit } = await cached(key, () => build(range, extra));
        res.set('X-Cache', hit ? 'HIT' : 'MISS');
        return ok(res, value);
      }),
    );
  };

  report('/growth', {}, (range) => svc.growth(range));
  report('/funnel', { source: z.string().trim().toLowerCase().max(40).optional() }, (range, { source }) => svc.funnel(range, { source: source ?? null }));
  report('/sources', {}, (range) => svc.sources(range));
  report('/contestants', {}, (range) => svc.contestants(range));
  report('/errors', {
    kind: z.enum(['server', 'client', 'all']).default('server'),
    limit: z.coerce.number().int().min(1).max(100).default(25),
  }, (range, { kind, limit }) => svc.errors(range, { kind, limit }));

  // health = cached history + a fresh "now" block (uptime, memory, database, open contests)
  router.get(
    '/health',
    validate({ query: z.object(rangeShape) }),
    asyncHandler(async (req, res) => {
      const range = resolveRange(req.query);
      const { value, hit } = await cached(`/health|${range.from}|${range.to}`, () => svc.health(range));
      res.set('X-Cache', hit ? 'HIT' : 'MISS');
      return ok(res, { ...value, now: await svc.healthNow(liveStats) });
    }),
  );

  // live = straight from memory, never cached
  router.get('/live', asyncHandler(async (_req, res) => ok(res, await svc.live(liveStats))));

  return router;
}

module.exports = { createAdminRouter, resolveRange };
