const path = require('node:path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const morgan = require('morgan');

const { env } = require('./config/env');
const { query } = require('./db/pool');
const { apiLimiter, authLimiter } = require('./middleware/rateLimit');
const { notFound, errorHandler } = require('./middleware/errorHandler');

const authRoutes = require('./modules/auth/auth.routes');
const profileRoutes = require('./modules/profile/profile.routes');
const questionRoutes = require('./modules/questions/questions.routes');
const contestRoutes = require('./modules/contests/contests.routes');
const { publicRouter: publicContestRoutes } = contestRoutes;
const historyRoutes = require('./modules/history/history.routes');
const resultsRoutes = require('./modules/results/results.routes');
const screenRoutes = require('./modules/screen/screen.routes');
const trackRoutes = require('./modules/track/track.routes');
const { createAdminRouter } = require('./modules/admin/admin.routes');
const { requestMetrics } = require('./middleware/requestMetrics');
const imageStorage = require('./modules/images/storage');

// Pictures may be served from another address (R2): the pages served here must be allowed to show them.
const imageOrigin = (() => {
  try { return env.IMAGE_PUBLIC_BASE_URL ? new URL(env.IMAGE_PUBLIC_BASE_URL).origin : null; } catch { return null; }
})();

const here = __dirname;
const publicDir = path.resolve(here, '../public');

/** liveStats() = what is open right now (contests, sockets); used by the super-admin pages. */
function createApp({ liveStats } = {}) {
  const app = express();

  app.set('trust proxy', env.TRUST_PROXY);
  app.disable('x-powered-by');

  // ---- security / transport middleware --------------------------------------
  app.use(helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    // Helmet's default CSP adds `upgrade-insecure-requests`, which makes browsers load the page's
    // scripts and styles over https. On a plain-http LAN (a classroom, 192.168.x.x) that breaks /join.
    contentSecurityPolicy: {
      useDefaults: true,
      directives: {
        'upgrade-insecure-requests': null,
        ...(imageOrigin ? { 'img-src': ["'self'", 'data:', imageOrigin] } : {}),
      },
    },
  }));
  app.use(cors({ origin: env.CORS_ORIGIN, credentials: true }));
  app.use(compression());
  app.use(requestMetrics);                                // route / status / duration, rolled up per minute
  if (env.LOG_FORMAT !== 'none') app.use(morgan(env.LOG_FORMAT));
  app.use(express.json({ limit: env.BODY_LIMIT }));

  // ---- health check ---------------------------------------------------------
  app.get('/health', async (_req, res) => {
    try {
      await query('SELECT 1');
      res.json({ status: 'ok', uptime: Math.round(process.uptime()) });
    } catch {
      res.status(503).json({ status: 'database_unreachable' });
    }
  });

  // ---- question pictures (local driver only; with R2 the bucket serves them) -----
  if (env.IMAGE_STORAGE === 'local') {
    app.use('/media', express.static(imageStorage.localRoot, {
      index: false, maxAge: '365d', immutable: true,
      setHeaders: (res) => res.setHeader('X-Content-Type-Options', 'nosniff'),
    }));
  }

  // ---- static pages served to players ---------------------------------------
  app.use('/static', express.static(publicDir, { maxAge: env.IS_PROD ? '1h' : 0 }));
  // Join form (+ the in-contest player screen): /join/<JOIN_CODE>
  app.get('/join/:code', (_req, res) => res.sendFile(path.join(publicDir, 'join.html')));
  // Final results page: /results/<RESULTS_TOKEN>
  app.get('/results/:token', (_req, res) => res.sendFile(path.join(publicDir, 'results.html')));

  // ---- REST API -------------------------------------------------------------
  app.use('/api', apiLimiter);
  app.use('/api/track', trackRoutes);                     // public: website visits and sign-up starts, rate limited, batched
  app.use('/api/admin', createAdminRouter({ liveStats })); // super admin only: growth, funnel, contestants, health, errors, live
  app.use('/api/auth', authLimiter, authRoutes);          // signup, login, refresh, forgot/reset password, google
  app.use('/api/profile', profileRoutes);                 // profile settings / updation          (JWT)
  app.use('/api/questions', questionRoutes);              // add, update, delete, display, soft-deleted list (JWT)
  app.use('/api/contests/:id/screen', screenRoutes);      // single-screen contests, no socket (JWT)
  app.use('/api/contests', contestRoutes);                // contest details create / update      (JWT)
  app.use('/api/history', historyRoutes);                 // contest history                      (JWT)
  app.use('/api/public/contests', publicContestRoutes);   // join-form info, no login
  app.use('/api/results', resultsRoutes);                 // final results data, signed link only

  app.use(notFound);
  app.use(errorHandler);

  return app;
}

module.exports = { createApp };
