-- 004: how a contest is played.
--   multi  = live contest over Socket.io on many devices (counts toward the daily contest quota)
--   single = played on one screen through REST only (unlimited, not counted)
-- Safe to run more than once.

ALTER TABLE history ADD COLUMN IF NOT EXISTS device_mode TEXT NOT NULL DEFAULT 'multi';

-- Contests that were started in single-screen mode before this column existed kept the flag in settings.
UPDATE history SET device_mode = 'single' WHERE settings->>'mode' = 'single' AND device_mode <> 'single';
UPDATE history SET settings = settings - 'mode' WHERE settings ? 'mode';

ALTER TABLE history DROP CONSTRAINT IF EXISTS chk_history_device_mode;
ALTER TABLE history ADD CONSTRAINT chk_history_device_mode CHECK (device_mode IN ('single', 'multi'));

-- The daily-quota count only looks at multi-device contests.
CREATE INDEX IF NOT EXISTS idx_history_user_created_multi ON history (user_id, created_at DESC) WHERE device_mode = 'multi';
