-- 008: data for the super-admin dashboard (growth, funnel, contestants, health, errors).
-- Safe to run more than once. Needs 007_user_role.sql.
--
--   1. small additions to users, history_participants and history
--   2. app_events        website visits + sign-up funnel events (POST /api/track and the server)
--   3. request_metrics   one row per minute / route / method / status  (not one row per request)
--   4. socket_metrics    one row per minute / metric / label
--   5. system_samples    one row per minute: memory, event-loop delay, live contests and sockets
--   6. app_errors        one row per day / error signature
-- Tables 3-6 and app_events are trimmed by src/jobs/maintenance.js (METRICS_RETENTION_DAYS, EVENTS_RETENTION_DAYS).

-- ---- 1a. users ---------------------------------------------------------------
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_login_at  TIMESTAMPTZ;   -- set on login (password and Google)
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_active_at TIMESTAMPTZ;   -- set on login and on token refresh
ALTER TABLE users ADD COLUMN IF NOT EXISTS signup_source  TEXT;          -- utm_source sent with sign-up (NULL = direct)

ALTER TABLE users DROP CONSTRAINT IF EXISTS chk_users_signup_source;
ALTER TABLE users ADD CONSTRAINT chk_users_signup_source CHECK (signup_source IS NULL OR char_length(signup_source) <= 40);

CREATE INDEX IF NOT EXISTS idx_users_created_at    ON users (created_at);
CREATE INDEX IF NOT EXISTS idx_users_last_active   ON users (last_active_at) WHERE last_active_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_users_signup_source ON users (signup_source, created_at);

-- ---- 1b. history_participants (a contestant in one contest) --------------------
-- joined_at and kicked_at already exist (002).
ALTER TABLE history_participants ADD COLUMN IF NOT EXISTS finished_at TIMESTAMPTZ;
ALTER TABLE history_participants ADD COLUMN IF NOT EXISTS status      TEXT NOT NULL DEFAULT 'joined';
ALTER TABLE history_participants ADD COLUMN IF NOT EXISTS device_id   TEXT;   -- random id kept in the player's browser, no personal data

ALTER TABLE history_participants DROP CONSTRAINT IF EXISTS chk_participants_status;
ALTER TABLE history_participants ADD CONSTRAINT chk_participants_status CHECK (status IN ('joined', 'finished', 'left', 'kicked'));
ALTER TABLE history_participants DROP CONSTRAINT IF EXISTS chk_participants_device_id;
ALTER TABLE history_participants ADD CONSTRAINT chk_participants_device_id CHECK (device_id IS NULL OR char_length(device_id) BETWEEN 8 AND 64);

-- Old rows: kicked players are 'kicked'; everybody in a finished contest 'finished'; the rest stay 'joined'.
UPDATE history_participants SET status = 'kicked' WHERE kicked_at IS NOT NULL AND status = 'joined';
UPDATE history_participants p
   SET status = 'finished', finished_at = COALESCE(h.ended_at, p.joined_at)
  FROM history h
 WHERE h.contest_id = p.contest_id AND h.status = 'finished' AND p.status = 'joined';

CREATE INDEX IF NOT EXISTS idx_participants_joined_at ON history_participants (joined_at);
CREATE INDEX IF NOT EXISTS idx_participants_device    ON history_participants (device_id, joined_at) WHERE device_id IS NOT NULL;

-- ---- 1c. history (a contest) -----------------------------------------------------
-- started_at and ended_at already exist.
ALTER TABLE history ADD COLUMN IF NOT EXISTS end_reason        TEXT;
ALTER TABLE history ADD COLUMN IF NOT EXISTS peak_participants INTEGER NOT NULL DEFAULT 0;

ALTER TABLE history DROP CONSTRAINT IF EXISTS chk_history_end_reason;
ALTER TABLE history ADD CONSTRAINT chk_history_end_reason
    CHECK (end_reason IS NULL OR end_reason IN ('completed', 'abandoned', 'ended_by_organiser', 'auto_ended'));

CREATE INDEX IF NOT EXISTS idx_history_created_at ON history (created_at);
CREATE INDEX IF NOT EXISTS idx_history_started_at ON history (started_at);
CREATE INDEX IF NOT EXISTS idx_history_user_created ON history (user_id, created_at);

-- ---- 2. app_events ----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS app_events (
    event_id    BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    event       TEXT NOT NULL CHECK (event IN ('visit', 'signup_started', 'signup_done', 'first_contest_created')),
    visitor_id  TEXT,                                    -- random id kept by the website (NULL for events the server records itself)
    user_id     BIGINT REFERENCES users(user_id) ON DELETE SET NULL,
    source      TEXT NOT NULL DEFAULT 'direct' CHECK (char_length(source) <= 40)
);
CREATE INDEX IF NOT EXISTS idx_app_events_created        ON app_events (created_at);
CREATE INDEX IF NOT EXISTS idx_app_events_event_created  ON app_events (event, created_at);
CREATE INDEX IF NOT EXISTS idx_app_events_source_created ON app_events (source, created_at);

-- ---- 3. request_metrics -------------------------------------------------------------
-- Duration buckets (ms): b50 <=50, b100 <=100, b250 <=250, b500 <=500, b1000 <=1000, b2500 <=2500, b_over >2500.
CREATE TABLE IF NOT EXISTS request_metrics (
    minute    TIMESTAMPTZ NOT NULL,
    route     TEXT        NOT NULL,                      -- pattern such as /api/contests/:id, never the raw URL
    method    TEXT        NOT NULL,
    status    SMALLINT    NOT NULL,
    count     INTEGER     NOT NULL DEFAULT 0,
    sum_ms    BIGINT      NOT NULL DEFAULT 0,
    max_ms    INTEGER     NOT NULL DEFAULT 0,
    b50       INTEGER     NOT NULL DEFAULT 0,
    b100      INTEGER     NOT NULL DEFAULT 0,
    b250      INTEGER     NOT NULL DEFAULT 0,
    b500      INTEGER     NOT NULL DEFAULT 0,
    b1000     INTEGER     NOT NULL DEFAULT 0,
    b2500     INTEGER     NOT NULL DEFAULT 0,
    b_over    INTEGER     NOT NULL DEFAULT 0,
    PRIMARY KEY (minute, route, method, status)
);
CREATE INDEX IF NOT EXISTS idx_request_metrics_route_minute ON request_metrics (route, minute);

-- ---- 4. socket_metrics ----------------------------------------------------------------
--   metric: connection | disconnect (label = reason) | join_request | join_failed (label = error code)
--           | join_approved | join_rejected
CREATE TABLE IF NOT EXISTS socket_metrics (
    minute  TIMESTAMPTZ NOT NULL,
    metric  TEXT        NOT NULL,
    label   TEXT        NOT NULL DEFAULT '',
    count   INTEGER     NOT NULL DEFAULT 0,
    PRIMARY KEY (minute, metric, label)
);

-- ---- 5. system_samples ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS system_samples (
    sampled_at         TIMESTAMPTZ PRIMARY KEY,
    rss_mb             INTEGER NOT NULL,
    heap_used_mb       INTEGER NOT NULL,
    loop_p50_ms        NUMERIC(8,2),
    loop_p99_ms        NUMERIC(8,2),
    open_contests      INTEGER NOT NULL DEFAULT 0,
    connected_sockets  INTEGER NOT NULL DEFAULT 0
);

-- ---- 6. app_errors ------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS app_errors (
    day         DATE        NOT NULL,                    -- in the report time zone (Asia/Kolkata)
    signature   TEXT        NOT NULL,                    -- md5(source | status | code | route | message with numbers masked)
    source      TEXT        NOT NULL CHECK (source IN ('http', 'socket')),
    status      SMALLINT    NOT NULL,
    code        TEXT        NOT NULL,
    route       TEXT        NOT NULL,                    -- URL pattern, or the socket event name
    message     TEXT        NOT NULL,
    count       INTEGER     NOT NULL DEFAULT 0,
    first_seen  TIMESTAMPTZ NOT NULL,
    last_seen   TIMESTAMPTZ NOT NULL,
    PRIMARY KEY (day, signature)
);
CREATE INDEX IF NOT EXISTS idx_app_errors_last_seen ON app_errors (last_seen);
