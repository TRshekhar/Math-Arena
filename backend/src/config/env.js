const path = require('node:path');
// Load backend/.env first, then the repo-root .env (first value wins).
require('dotenv').config({ path: [path.resolve(__dirname, '../../.env'), path.resolve(__dirname, '../../../.env')] });
// The repo's root .env names the Neon connection string NEON_CONNECTION_STRING.
if (!process.env.DATABASE_URL && process.env.NEON_CONNECTION_STRING) process.env.DATABASE_URL = process.env.NEON_CONNECTION_STRING;
const { z } = require('zod');

// ---- tiny helpers: empty string == "not set" -> default applies ----------
const blank = (v) => (v === '' || v === undefined ? undefined : v);
const str = (def) => z.preprocess(blank, z.string().default(def));
const num = (def, { min, max, int = true } = {}) => {
  let s = z.coerce.number();
  if (int) s = s.int();
  if (min !== undefined) s = s.min(min);
  if (max !== undefined) s = s.max(max);
  return z.preprocess(blank, s.default(def));
};
const bool = (def) =>
  z.preprocess(
    blank,
    z
      .string()
      .default(String(def))
      .transform((v) => ['true', '1', 'yes', 'on'].includes(v.toLowerCase())),
  );
const secret = z.string().min(32, 'must be at least 32 characters');

const schema = z.object({
  // Server
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: str('0.0.0.0'),
  PORT: num(5000, { min: 1, max: 65535 }),
  TRUST_PROXY: num(0, { min: 0 }),
  BODY_LIMIT: str('1mb'),
  LOG_FORMAT: str('dev'),
  CORS_ORIGINS: str('*'),
  CLIENT_URL: str('http://localhost:5173'),

  // PostgreSQL
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  DB_SSL: bool(false),
  DB_SSL_REJECT_UNAUTHORIZED: bool(true),
  DB_POOL_MAX: num(10, { min: 1 }),
  DB_IDLE_TIMEOUT_MS: num(30000, { min: 0 }),
  DB_CONNECTION_TIMEOUT_MS: num(5000, { min: 0 }),

  // Auth
  JWT_ACCESS_SECRET: secret,
  JWT_ACCESS_EXPIRES_IN: str('15m'),
  JWT_REFRESH_SECRET: secret,
  JWT_REFRESH_EXPIRES_IN: str('7d'),
  RESULTS_TOKEN_SECRET: secret,
  RESULTS_TOKEN_EXPIRES_IN: str('30d'),
  PLAYER_TOKEN_EXPIRES_IN: str('12h'),
  BCRYPT_ROUNDS: num(12, { min: 4, max: 15 }),
  PASSWORD_MIN_LENGTH: num(8, { min: 6, max: 72 }),
  PASSWORD_RESET_EXPIRES_MIN: num(30, { min: 1 }),
  RESET_PASSWORD_PATH: str('/reset-password'),
  GOOGLE_CLIENT_ID: str(''),

  // Mail
  SMTP_HOST: str(''),
  SMTP_PORT: num(587, { min: 1, max: 65535 }),
  SMTP_SECURE: bool(false),
  SMTP_USER: str(''),
  SMTP_PASS: str(''),
  MAIL_FROM: str('BrainBlitz <no-reply@brainblitz.local>'),

  // REST rate limiting
  RATE_LIMIT_WINDOW_MS: num(900000, { min: 1000 }),
  RATE_LIMIT_MAX: num(600, { min: 1 }),
  AUTH_RATE_LIMIT_MAX: num(30, { min: 1 }),

  // Questions
  QUESTION_TIME_MIN_SECONDS: num(5, { min: 5, max: 600 }),
  QUESTION_TIME_MAX_SECONDS: num(600, { min: 5, max: 600 }),
  SOFT_DELETE_RETENTION_DAYS: num(30, { min: 1 }),

  // Contests
  MAX_PARTICIPANTS: num(50, { min: 2, max: 50 }),
  MAX_QUESTIONS_PER_CONTEST: num(100, { min: 1, max: 500 }),
  MAX_PARALLEL_CONTESTS_PER_ADMIN: num(5, { min: 1 }),
  // Contests one user may create per calendar day (0 = no limit). Cancelled contests still count.
  CONTESTS_PER_DAY: num(3, { min: 0 }),
  // A live single-screen contest with no end after this many hours is cancelled by the maintenance job.
  SINGLE_SCREEN_STALE_HOURS: num(12, { min: 1 }),
  // Time zone that decides where "a day" starts and ends (IANA name, e.g. Asia/Kolkata).
  CONTEST_DAY_TIMEZONE: z.preprocess(blank, z.string().default('UTC').refine((tz) => {
    try { new Intl.DateTimeFormat('en', { timeZone: tz }); return true; } catch { return false; }
  }, 'must be a valid IANA time zone, e.g. Asia/Kolkata')),
  MAX_LIVE_CONTESTS: num(200, { min: 1 }),
  JOIN_CODE_LENGTH: num(6, { min: 4, max: 12 }),
  PIN_MIN_LENGTH: num(4, { min: 1 }),
  PIN_MAX_LENGTH: num(32, { min: 1 }),
  PARTICIPANT_NAME_MIN: num(2, { min: 1 }),
  PARTICIPANT_NAME_MAX: num(24, { min: 1 }),
  MAX_PENDING_REQUESTS: num(100, { min: 1 }),
  MAX_JOIN_ATTEMPTS: num(8, { min: 1 }),
  JOIN_ATTEMPT_WINDOW_SECONDS: num(300, { min: 1 }),
  COUNTDOWN_SECONDS: num(3, { min: 0, max: 10 }),
  RESULT_PAUSE_SECONDS: num(4, { min: 0, max: 60 }),
  ANSWER_GRACE_MS: num(400, { min: 0, max: 5000 }),
  ANSWER_MAX_LENGTH: num(100, { min: 1, max: 1000 }),
  ADMIN_ABANDON_MINUTES: num(15, { min: 1 }),
  PAUSE_MAX_MINUTES: num(30, { min: 1 }),
  TEST_TOTAL_MIN_SECONDS: num(30, { min: 5 }),
  TEST_TOTAL_MAX_SECONDS: num(14400, { min: 30 }),
  REPORT_MESSAGE_MAX: num(300, { min: 1 }),
  HAND_MESSAGE_MAX: num(140, { min: 1 }),
  HAND_COOLDOWN_MS: num(2000, { min: 0 }),
  CONTEST_CLEANUP_SECONDS: num(120, { min: 1 }),
  POINTS_PER_CORRECT: num(100, { min: 0 }),
  SPEED_BONUS_MAX: num(50, { min: 0 }),
  WRONG_ANSWER_PENALTY: num(0, { min: 0 }),
  SUBJECTIVE_NUMERIC_TOLERANCE: num(0.000001, { min: 0, int: false }),
  SUBJECTIVE_FUZZY: bool(true),
  CANCEL_ORPHAN_CONTESTS_ON_BOOT: bool(true),
  LEADERBOARD_SIZE: num(5, { min: 1, max: 50 }),

  // Socket.io
  SOCKET_PING_INTERVAL_MS: num(25000, { min: 1000 }),
  SOCKET_PING_TIMEOUT_MS: num(20000, { min: 1000 }),
  SOCKET_MAX_PAYLOAD_BYTES: num(100000, { min: 1000 }),

  // Maintenance
  // ---- analytics / super-admin dashboard ----
  REPORT_TIMEZONE: str('Asia/Kolkata'),               // reports bucket days in this time zone
  METRICS_ENABLED: bool(true),                        // request / socket / system metrics and error counts
  METRICS_RETENTION_DAYS: num(30, { min: 1 }),        // request_metrics, socket_metrics, system_samples
  EVENTS_RETENTION_DAYS: num(90, { min: 1 }),         // app_events, app_errors
  TRACK_RATE_LIMIT_PER_MINUTE: num(60, { min: 1 }),   // POST /api/track, per IP
  TRACK_MAX_BATCH: num(20, { min: 1, max: 100 }),     // events per POST /api/track
  ADMIN_QUERY_TIMEOUT_MS: num(5000, { min: 500 }),    // statement_timeout of every /api/admin query
  ADMIN_CACHE_SECONDS: num(60, { min: 0 }),           // /api/admin answers are cached this long (0 = off)
  ADMIN_MAX_CONCURRENT_QUERIES: num(2, { min: 1 }),   // report queries running at the same time
  ENABLE_MAINTENANCE_JOBS: bool(true),
  MAINTENANCE_INTERVAL_HOURS: num(24, { min: 1 }),
  PARTITIONS_MONTHS_AHEAD: num(3, { min: 1, max: 24 }),

  // Question images
  IMAGE_STORAGE: z.preprocess(blank, z.enum(['local', 'r2']).default('local')),
  IMAGE_PUBLIC_BASE_URL: str(''),                         // where browsers load images from (R2 public domain); local: http://localhost:PORT/media
  IMAGE_LOCAL_DIR: str('uploads'),                        // local driver only (relative to backend/)
  R2_ACCOUNT_ID: str(''),
  R2_ACCESS_KEY_ID: str(''),
  R2_SECRET_ACCESS_KEY: str(''),
  R2_BUCKET: str(''),
  QUESTION_IMAGE_MAX_BYTES: num(2097152, { min: 10240 }),         // largest file a user may upload (2 MB)
  QUESTION_IMAGE_MAX_DIMENSION: num(1600, { min: 200, max: 4000 }), // longest side after resizing, in px
  QUESTION_IMAGE_MAX_PIXELS: num(40000000, { min: 1000000 }),     // refuse huge pictures before decoding them
  QUESTION_IMAGE_WEBP_QUALITY: num(82, { min: 40, max: 100 }),
  IMAGE_ALT_MAX_LENGTH: num(200, { min: 20, max: 500 }),
  IMAGE_QUOTA_BYTES_PER_USER: num(104857600, { min: 1048576 }),   // 100 MB per user
  IMAGE_UPLOAD_RATE_LIMIT_PER_MINUTE: num(20, { min: 1 }),
  IMAGE_ORPHAN_GRACE_HOURS: num(24, { min: 1 }),                  // an unused upload is deleted after this long
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:');
  for (const issue of parsed.error.issues) console.error(`  - ${issue.path.join('.')}: ${issue.message}`);
  process.exit(1);
}

const data = parsed.data;
const origins = data.CORS_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean);

const env = Object.freeze({
  ...data,
  IS_PROD: data.NODE_ENV === 'production',
  // `true` makes cors/socket.io reflect any origin (development only)
  CORS_ORIGIN: origins.includes('*') ? true : origins,
});

const fatal = (msg) => {
  console.error(`Invalid environment configuration: ${msg}`);
  process.exit(1);
};
if (env.QUESTION_TIME_MIN_SECONDS > env.QUESTION_TIME_MAX_SECONDS) {
  fatal('QUESTION_TIME_MIN_SECONDS must be <= QUESTION_TIME_MAX_SECONDS');
}
if (env.IMAGE_STORAGE === 'r2') {
  for (const k of ['R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET', 'IMAGE_PUBLIC_BASE_URL']) {
    if (!env[k]) fatal(`${k} is required when IMAGE_STORAGE=r2`);
  }
}
if (env.PIN_MIN_LENGTH > env.PIN_MAX_LENGTH) fatal('PIN_MIN_LENGTH must be <= PIN_MAX_LENGTH');
if (env.PARTICIPANT_NAME_MIN > env.PARTICIPANT_NAME_MAX) fatal('PARTICIPANT_NAME_MIN must be <= PARTICIPANT_NAME_MAX');
if (env.IS_PROD) {
  for (const k of ['JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET', 'RESULTS_TOKEN_SECRET']) {
    if (env[k].includes('change-me')) fatal(`${k} still has the example value; set a real secret`);
  }
  if (env.CORS_ORIGIN === true) fatal('CORS_ORIGINS must list real origins in production (not *)');
}

module.exports = { env };
