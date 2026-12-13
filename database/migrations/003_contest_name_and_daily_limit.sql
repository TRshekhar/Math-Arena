-- 003: contest name + support for the "max contests per user per day" rule.
-- Safe to run more than once.

-- The contest name lives in history.title (added in 002). This keeps older databases consistent.
ALTER TABLE history ADD COLUMN IF NOT EXISTS title TEXT NOT NULL DEFAULT 'Untitled contest';
ALTER TABLE history ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now();

-- No blank names, and keep them within the length the API accepts (2..100).
UPDATE history SET title = 'Untitled contest' WHERE btrim(title) = '';
ALTER TABLE history DROP CONSTRAINT IF EXISTS chk_history_title_length;
ALTER TABLE history ADD CONSTRAINT chk_history_title_length
    CHECK (char_length(btrim(title)) BETWEEN 2 AND 100) NOT VALID;  -- NOT VALID: old rows are not re-checked

-- The daily limit counts a user's contests created since local midnight; this index makes that cheap.
CREATE INDEX IF NOT EXISTS idx_history_user_created ON history (user_id, created_at DESC);
