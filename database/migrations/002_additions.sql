-- BrainBlitz additions on top of schema.sql (applied by `npm run migrate`)

-- ---- users: OAuth, avatar, token revocation ---------------------------------
ALTER TABLE users ALTER COLUMN password DROP NOT NULL;   -- Google-only accounts have no password

ALTER TABLE users
    ADD COLUMN auth_provider  TEXT        NOT NULL DEFAULT 'local'
                              CHECK (auth_provider IN ('local', 'google')),
    ADD COLUMN google_id      TEXT,
    ADD COLUMN avatar_url     TEXT,
    ADD COLUMN token_version  INTEGER     NOT NULL DEFAULT 0,   -- bump to invalidate refresh tokens
    ADD COLUMN updated_at     TIMESTAMPTZ NOT NULL DEFAULT now();

CREATE UNIQUE INDEX uq_users_google_id ON users (google_id) WHERE google_id IS NOT NULL;

ALTER TABLE users
    ADD CONSTRAINT chk_users_local_has_password
    CHECK (auth_provider <> 'local' OR password IS NOT NULL);

-- ---- forgot password --------------------------------------------------------
CREATE TABLE password_resets (
    reset_id    BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id     BIGINT      NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    token_hash  TEXT        NOT NULL UNIQUE,          -- sha256 of the emailed token
    expires_at  TIMESTAMPTZ NOT NULL,
    used_at     TIMESTAMPTZ,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_password_resets_user ON password_resets (user_id);

-- ---- history: contest details ----------------------------------------------
ALTER TABLE history
    ADD COLUMN title          TEXT        NOT NULL DEFAULT 'Untitled contest',
    ADD COLUMN join_code      TEXT,
    ADD COLUMN join_pin_hash  TEXT,
    ADD COLUMN settings       JSONB       NOT NULL DEFAULT '{}'::jsonb,
    ADD COLUMN created_at     TIMESTAMPTZ NOT NULL DEFAULT now();

-- A code is unique only while its contest is open, so codes can be reused later.
CREATE UNIQUE INDEX uq_history_join_code
    ON history (join_code)
    WHERE join_code IS NOT NULL AND status IN ('scheduled', 'live');

-- ---- history_participants ---------------------------------------------------
ALTER TABLE history_participants
    ADD COLUMN joined_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    ADD COLUMN kicked_at  TIMESTAMPTZ;
