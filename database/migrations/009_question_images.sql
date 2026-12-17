-- 009: images on questions (the question itself and each MCQ option).
-- The file lives in object storage (Cloudflare R2); the database keeps only a small row about it.
-- A contest keeps its own list of images (history_question_images), so editing or deleting a question
-- never changes an old contest. Safe to run more than once.

CREATE TABLE IF NOT EXISTS images (
    image_id     BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id      BIGINT      NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    storage_key  TEXT        NOT NULL UNIQUE,                 -- random, unguessable path in the bucket
    mime         TEXT        NOT NULL DEFAULT 'image/webp',
    bytes        INTEGER     NOT NULL CHECK (bytes > 0),
    width        INTEGER     NOT NULL CHECK (width > 0),
    height       INTEGER     NOT NULL CHECK (height > 0),
    sha256       TEXT        NOT NULL,                        -- of the stored file: the same picture is stored once per user
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_images_user_sha ON images (user_id, sha256);
CREATE INDEX IF NOT EXISTS idx_images_created ON images (created_at);

-- slot: 'Q' = the question, 'A'..'D' = an MCQ option.
CREATE TABLE IF NOT EXISTS question_images (
    question_id  BIGINT   NOT NULL REFERENCES questions(question_id) ON DELETE CASCADE,
    slot         CHAR(1)  NOT NULL CHECK (slot IN ('Q', 'A', 'B', 'C', 'D')),
    image_id     BIGINT   NOT NULL REFERENCES images(image_id),
    alt          TEXT,                                        -- optional description
    PRIMARY KEY (question_id, slot)
);
CREATE INDEX IF NOT EXISTS idx_question_images_image ON question_images (image_id);

-- The copy a contest keeps (same idea as the text snapshot in migration 005).
CREATE TABLE IF NOT EXISTS history_question_images (
    contest_id   BIGINT   NOT NULL,
    question_id  BIGINT   NOT NULL,
    slot         CHAR(1)  NOT NULL CHECK (slot IN ('Q', 'A', 'B', 'C', 'D')),
    image_id     BIGINT   NOT NULL REFERENCES images(image_id),
    alt          TEXT,
    PRIMARY KEY (contest_id, question_id, slot),
    FOREIGN KEY (contest_id, question_id) REFERENCES history_questions (contest_id, question_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_history_question_images_image ON history_question_images (image_id);
