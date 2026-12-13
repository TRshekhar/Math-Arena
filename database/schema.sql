-- ============================================================
-- BrainBlitz Database Schema (PostgreSQL 14+)
-- Run with:  psql -U OmPrakash -d brainblitz -f schema.sql
-- ============================================================

BEGIN;

-- ------------------------------------------------------------
-- 1. USERS
-- ------------------------------------------------------------
CREATE TABLE users (
    user_id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    email           TEXT        NOT NULL CHECK (position('@' IN email) > 1),
    password        TEXT        NOT NULL,              -- bcrypt / argon2 hash only
    name            TEXT        NOT NULL,
    question_quota  INTEGER     NOT NULL DEFAULT 50 CHECK (question_quota >= 0),  -- allowed to store (plan limit)
    question_count  INTEGER     NOT NULL DEFAULT 0  CHECK (question_count >= 0),  -- currently stored (auto-maintained)
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Case-insensitive unique email
CREATE UNIQUE INDEX uq_users_email_lower ON users (lower(email));

-- ------------------------------------------------------------
-- 2. QUESTIONS  (one row per question, soft delete supported)
-- ------------------------------------------------------------
CREATE TABLE questions (
    question_id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id              BIGINT   NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    question_text        TEXT     NOT NULL,
    question_type        TEXT     NOT NULL DEFAULT 'mcq'
                                  CHECK (question_type IN ('mcq', 'subjective')),
    difficulty           TEXT     NOT NULL DEFAULT 'easy'
                                  CHECK (difficulty IN ('easy', 'medium', 'hard')),
    category             TEXT,
    option_a             TEXT,
    option_b             TEXT,
    option_c             TEXT,
    option_d             TEXT,
    correct_answer       TEXT     NOT NULL,            -- 'A'-'D' for MCQ, numeric text for subjective

    -- Time settings (seconds)
    default_time_seconds INTEGER  NOT NULL DEFAULT 25
                                  CHECK (default_time_seconds BETWEEN 5 AND 600),
    ideal_time_seconds   INTEGER  CHECK (ideal_time_seconds > 0),   -- auto-filled if NULL on insert
    ideal_time_source    TEXT     NOT NULL DEFAULT 'estimated'
                                  CHECK (ideal_time_source IN ('estimated', 'measured', 'manual')),

    created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at           TIMESTAMPTZ,                  -- soft delete: NULL = active

    CHECK (
        question_type = 'subjective'
        OR (option_a IS NOT NULL AND option_b IS NOT NULL
            AND option_c IS NOT NULL AND option_d IS NOT NULL
            AND correct_answer IN ('A', 'B', 'C', 'D'))
    )
);

-- Normal lookups only see active rows
CREATE INDEX idx_questions_user_filter
    ON questions (user_id, difficulty, category)
    WHERE deleted_at IS NULL;

-- Small index used only by the purge job
CREATE INDEX idx_questions_deleted
    ON questions (deleted_at)
    WHERE deleted_at IS NOT NULL;

-- Before insert: enforce quota atomically + fill ideal time estimate.
-- The UPDATE takes a row lock on the user, so concurrent inserts cannot
-- overshoot the quota.
CREATE FUNCTION trg_questions_before_insert() RETURNS trigger AS $$
BEGIN
    UPDATE users
       SET question_count = question_count + 1
     WHERE user_id = NEW.user_id
       AND question_count < question_quota;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Question quota reached (or user % not found)', NEW.user_id
            USING ERRCODE = 'check_violation';
    END IF;

    IF NEW.ideal_time_seconds IS NULL THEN
        NEW.ideal_time_seconds := CASE NEW.question_type
            WHEN 'mcq' THEN CASE NEW.difficulty
                              WHEN 'easy' THEN 10 WHEN 'medium' THEN 20 ELSE 35 END
            ELSE            CASE NEW.difficulty
                              WHEN 'easy' THEN 20 WHEN 'medium' THEN 40 ELSE 70 END
        END;
        NEW.ideal_time_source := 'estimated';
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER questions_before_insert
    BEFORE INSERT ON questions
    FOR EACH ROW EXECUTE FUNCTION trg_questions_before_insert();

-- Hard delete: only ACTIVE rows free a quota slot
-- (soft-deleted rows already freed theirs when they were soft-deleted)
CREATE FUNCTION trg_questions_after_delete() RETURNS trigger AS $$
BEGIN
    IF OLD.deleted_at IS NULL THEN
        UPDATE users
           SET question_count = GREATEST(question_count - 1, 0)
         WHERE user_id = OLD.user_id;
    END IF;
    RETURN OLD;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER questions_after_delete
    AFTER DELETE ON questions
    FOR EACH ROW EXECUTE FUNCTION trg_questions_after_delete();

-- Soft delete / restore: adjust the quota counter
CREATE FUNCTION trg_questions_after_soft_delete() RETURNS trigger AS $$
BEGIN
    IF OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL THEN
        -- soft delete: free one quota slot
        UPDATE users
           SET question_count = GREATEST(question_count - 1, 0)
         WHERE user_id = NEW.user_id;

    ELSIF OLD.deleted_at IS NOT NULL AND NEW.deleted_at IS NULL THEN
        -- restore: take a quota slot back (atomic check, same as insert)
        UPDATE users
           SET question_count = question_count + 1
         WHERE user_id = NEW.user_id
           AND question_count < question_quota;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'Cannot restore question: quota reached for user %', NEW.user_id
                USING ERRCODE = 'check_violation';
        END IF;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER questions_after_soft_delete
    AFTER UPDATE OF deleted_at ON questions
    FOR EACH ROW
    WHEN (OLD.deleted_at IS DISTINCT FROM NEW.deleted_at)
    EXECUTE FUNCTION trg_questions_after_soft_delete();

-- ------------------------------------------------------------
-- 3. HISTORY  (one row per contest)
-- ------------------------------------------------------------
CREATE TABLE history (
    contest_id        BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id           BIGINT   NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,  -- host
    contest_type      TEXT     NOT NULL CHECK (contest_type IN ('versus', 'test')),
    num_participants  SMALLINT NOT NULL CHECK (num_participants BETWEEN 2 AND 50),
    status            TEXT     NOT NULL DEFAULT 'scheduled'
                               CHECK (status IN ('scheduled', 'live', 'finished', 'cancelled')),
    started_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    ended_at          TIMESTAMPTZ,
    winner            TEXT,
    CHECK (ended_at IS NULL OR ended_at >= started_at)
);

CREATE INDEX idx_history_user_started ON history (user_id, started_at DESC);

-- ------------------------------------------------------------
-- 4. HISTORY_QUESTIONS  (questions used in a contest, with time record)
--    Time settings are SNAPSHOTTED so later edits to a question
--    never change what happened in an old contest.
-- ------------------------------------------------------------
CREATE TABLE history_questions (
    contest_id            BIGINT   NOT NULL REFERENCES history(contest_id) ON DELETE CASCADE,
    question_id           BIGINT   NOT NULL REFERENCES questions(question_id),
    position              SMALLINT NOT NULL,                -- order asked

    default_time_seconds  INTEGER  NOT NULL CHECK (default_time_seconds > 0),  -- copied from question
    ideal_time_seconds    INTEGER  NOT NULL CHECK (ideal_time_seconds > 0),    -- copied from question
    extended_seconds      INTEGER  NOT NULL DEFAULT 0 CHECK (extended_seconds >= 0),  -- total added mid-contest
    extension_count       SMALLINT NOT NULL DEFAULT 0 CHECK (extension_count >= 0),
    last_extended_at      TIMESTAMPTZ,
    time_limit_seconds    INTEGER GENERATED ALWAYS AS (default_time_seconds + extended_seconds) STORED,

    PRIMARY KEY (contest_id, question_id),
    UNIQUE (contest_id, position)
);

CREATE INDEX idx_history_questions_question ON history_questions (question_id);

-- ------------------------------------------------------------
-- 5. HISTORY_PARTICIPANTS  (teams / players, guests allowed)
-- ------------------------------------------------------------
CREATE TABLE history_participants (
    participant_id  BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    contest_id      BIGINT   NOT NULL REFERENCES history(contest_id) ON DELETE CASCADE,
    display_name    TEXT     NOT NULL,
    team            SMALLINT CHECK (team IN (1, 2)),         -- versus mode; NULL for test
    score           INTEGER  NOT NULL DEFAULT 0,
    UNIQUE (contest_id, participant_id)
);

CREATE INDEX idx_participants_contest ON history_participants (contest_id);

-- ------------------------------------------------------------
-- 6. SPEED TAG FUNCTION
--    ratio = time taken / ideal time
--      <= 0.50  very_fast
--      <= 0.80  fast
--      <= 1.20  medium
--      <= 2.00  slow
--      >  2.00  too_slow
-- ------------------------------------------------------------
CREATE FUNCTION speed_tag_for_ratio(r NUMERIC) RETURNS TEXT AS $$
    SELECT CASE
        WHEN r IS NULL  THEN NULL
        WHEN r <= 0.50  THEN 'very_fast'
        WHEN r <= 0.80  THEN 'fast'
        WHEN r <= 1.20  THEN 'medium'
        WHEN r <= 2.00  THEN 'slow'
        ELSE 'too_slow'
    END;
$$ LANGUAGE sql IMMUTABLE;

-- ------------------------------------------------------------
-- 7. HISTORY_ANSWERS  (one row per participant per question)
--    PARTITIONED BY MONTH on contest_month.
--
--    displayed_at = when the question appeared on the student's screen
--    answered_at  = when the student marked the answer (NULL = timed out)
--
--    contest_month = first day (UTC) of the month the CONTEST STARTED.
--    The APPLICATION must supply it on every insert:
--        date_trunc('month', history.started_at AT TIME ZONE 'UTC')::date
--    A trigger rejects a wrong value. All answers of one contest share it,
--    so "one answer per participant per question" stays exactly enforced.
--    Do not change history.started_at to another month once answers exist.
-- ------------------------------------------------------------
-- (A plain sequence is used because identity columns on partitioned
--  tables are only supported from PostgreSQL 17.)
CREATE SEQUENCE history_answers_id_seq;

CREATE TABLE history_answers (
    answer_id         BIGINT   NOT NULL DEFAULT nextval('history_answers_id_seq'),
    contest_month     DATE     NOT NULL,           -- partition key, supplied by the app
    contest_id        BIGINT   NOT NULL,
    participant_id    BIGINT   NOT NULL,
    question_id       BIGINT   NOT NULL,

    displayed_at      TIMESTAMPTZ NOT NULL,
    answered_at       TIMESTAMPTZ,
    selected_answer   TEXT,
    is_correct        BOOLEAN,

    -- Auto-filled by trigger when answered_at is set
    response_time_ms  INTEGER CHECK (response_time_ms >= 0),
    speed_ratio       NUMERIC(6,2),
    speed_tag         TEXT CHECK (speed_tag IN ('very_fast', 'fast', 'medium', 'slow', 'too_slow')),

    CONSTRAINT pk_history_answers
        PRIMARY KEY (answer_id, contest_month),
    CONSTRAINT uq_history_answers_participant_question
        UNIQUE (participant_id, question_id, contest_month),
    CONSTRAINT fk_history_answers_question
        FOREIGN KEY (contest_id, question_id)
        REFERENCES history_questions (contest_id, question_id) ON DELETE CASCADE,
    CONSTRAINT fk_history_answers_participant
        FOREIGN KEY (contest_id, participant_id)
        REFERENCES history_participants (contest_id, participant_id) ON DELETE CASCADE,
    CONSTRAINT chk_history_answers_times
        CHECK (answered_at IS NULL OR answered_at >= displayed_at),
    CONSTRAINT chk_history_answers_month
        CHECK (contest_month = date_trunc('month', contest_month)::date)
) PARTITION BY RANGE (contest_month);

ALTER SEQUENCE history_answers_id_seq OWNED BY history_answers.answer_id;

-- Indexes on the parent are created automatically on every partition
CREATE INDEX idx_answers_contest_question ON history_answers (contest_id, question_id);
CREATE INDEX idx_answers_question_correct ON history_answers (question_id) WHERE is_correct;

-- Creates the partition for the month containing p_month (safe to re-run).
CREATE FUNCTION create_answers_partition(p_month DATE) RETURNS TEXT AS $$
DECLARE
    v_start DATE := p_month - (EXTRACT(day FROM p_month)::INT - 1);
    v_name  TEXT := format('history_answers_%s', to_char(v_start, 'YYYY_MM'));
BEGIN
    EXECUTE format(
        'CREATE TABLE IF NOT EXISTS %I PARTITION OF history_answers FOR VALUES FROM (%L) TO (%L)',
        v_name, v_start, (v_start + INTERVAL '1 month')::DATE
    );
    RETURN v_name;
END;
$$ LANGUAGE plpgsql;

-- Creates the current month plus N months ahead.
-- Schedule monthly, e.g. with pg_cron:
--   SELECT cron.schedule('answers-partitions', '0 2 25 * *',
--                        $$SELECT ensure_answers_partitions(3)$$);
CREATE FUNCTION ensure_answers_partitions(p_months_ahead INTEGER DEFAULT 3) RETURNS VOID AS $$
BEGIN
    FOR i IN 0..p_months_ahead LOOP
        PERFORM create_answers_partition(
            ((now() AT TIME ZONE 'UTC')::DATE + (i * INTERVAL '1 month'))::DATE
        );
    END LOOP;
END;
$$ LANGUAGE plpgsql;

-- Safety net so an insert never fails if a monthly partition is missing.
-- Monitor it: SELECT count(*) FROM history_answers_default; must stay 0.
CREATE TABLE history_answers_default PARTITION OF history_answers DEFAULT;

-- Initial partitions: last month, this month and 3 months ahead
DO $$
BEGIN
    FOR i IN -1..3 LOOP
        PERFORM create_answers_partition(
            ((now() AT TIME ZONE 'UTC')::DATE + (i * INTERVAL '1 month'))::DATE
        );
    END LOOP;
END;
$$;

-- Rejects a contest_month that does not match the contest's start month.
CREATE FUNCTION trg_answers_validate_month() RETURNS trigger AS $$
DECLARE
    v_expected DATE;
BEGIN
    SELECT date_trunc('month', started_at AT TIME ZONE 'UTC')::DATE
      INTO v_expected
      FROM history
     WHERE contest_id = NEW.contest_id;

    IF v_expected IS DISTINCT FROM NEW.contest_month THEN
        RAISE EXCEPTION 'contest_month % does not match contest % (expected %)',
            NEW.contest_month, NEW.contest_id, v_expected
            USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER answers_validate_month
    BEFORE INSERT ON history_answers
    FOR EACH ROW EXECUTE FUNCTION trg_answers_validate_month();

-- Fills response_time_ms, speed_ratio and speed_tag from the timestamps
CREATE FUNCTION trg_answers_compute_speed() RETURNS trigger AS $$
DECLARE
    v_ideal INTEGER;
BEGIN
    IF NEW.answered_at IS NOT NULL THEN
        NEW.response_time_ms :=
            GREATEST(0, (EXTRACT(EPOCH FROM (NEW.answered_at - NEW.displayed_at)) * 1000)::INTEGER);

        SELECT ideal_time_seconds INTO v_ideal
          FROM history_questions
         WHERE contest_id = NEW.contest_id AND question_id = NEW.question_id;

        NEW.speed_ratio := ROUND((NEW.response_time_ms / 1000.0) / v_ideal, 2);
        NEW.speed_tag   := speed_tag_for_ratio(NEW.speed_ratio);
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER answers_compute_speed
    BEFORE INSERT OR UPDATE OF answered_at, displayed_at ON history_answers
    FOR EACH ROW EXECUTE FUNCTION trg_answers_compute_speed();

-- ------------------------------------------------------------
-- 8. IDEAL TIME RECALCULATION  (run nightly via cron / pg_cron)
--    Replaces the estimate with the MEDIAN time of correct answers
--    once at least 30 samples exist. Old contests are unaffected
--    because they use the snapshot in history_questions.
-- ------------------------------------------------------------
CREATE FUNCTION recalc_ideal_time(p_question_id BIGINT) RETURNS VOID AS $$
DECLARE
    v_median NUMERIC;
    v_n      INTEGER;
BEGIN
    SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY response_time_ms), count(*)
      INTO v_median, v_n
      FROM history_answers
     WHERE question_id = p_question_id
       AND is_correct
       AND response_time_ms IS NOT NULL;

    IF v_n >= 30 THEN
        UPDATE questions
           SET ideal_time_seconds = GREATEST(1, CEIL(v_median / 1000.0)::INTEGER),
               ideal_time_source  = 'measured'
         WHERE question_id = p_question_id
           AND ideal_time_source <> 'manual';
    END IF;
END;
$$ LANGUAGE plpgsql;

-- ------------------------------------------------------------
-- 9. SOFT DELETE HELPERS
-- ------------------------------------------------------------
-- View of active questions (use this in the app)
CREATE VIEW active_questions AS
SELECT * FROM questions WHERE deleted_at IS NULL;

-- The user_id check stops one user from deleting another user's question.
CREATE FUNCTION soft_delete_question(p_question_id BIGINT, p_user_id BIGINT)
RETURNS BOOLEAN AS $$
BEGIN
    UPDATE questions
       SET deleted_at = now()
     WHERE question_id = p_question_id
       AND user_id = p_user_id
       AND deleted_at IS NULL;
    RETURN FOUND;
END;
$$ LANGUAGE plpgsql;

CREATE FUNCTION restore_question(p_question_id BIGINT, p_user_id BIGINT)
RETURNS BOOLEAN AS $$
BEGIN
    UPDATE questions
       SET deleted_at = NULL
     WHERE question_id = p_question_id
       AND user_id = p_user_id
       AND deleted_at IS NOT NULL;
    RETURN FOUND;
END;
$$ LANGUAGE plpgsql;

-- Permanently removes soft-deleted questions older than the given age,
-- unless they were used in any contest. Returns the number purged.
-- Schedule daily, e.g. with pg_cron:
--   SELECT cron.schedule('purge-questions', '30 3 * * *',
--                        $$SELECT purge_deleted_questions('30 days')$$);
CREATE FUNCTION purge_deleted_questions(p_older_than INTERVAL DEFAULT INTERVAL '30 days')
RETURNS INTEGER AS $$
DECLARE
    v_count INTEGER;
BEGIN
    DELETE FROM questions q
     WHERE q.deleted_at IS NOT NULL
       AND q.deleted_at < now() - p_older_than
       AND NOT EXISTS (
            SELECT 1 FROM history_questions hq WHERE hq.question_id = q.question_id
       );
    GET DIAGNOSTICS v_count = ROW_COUNT;
    RETURN v_count;
END;
$$ LANGUAGE plpgsql;

-- ------------------------------------------------------------
-- 10. PARTICIPANT SPEED SUMMARY  (overall tag per student per contest)
-- ------------------------------------------------------------
CREATE VIEW participant_speed_summary AS
SELECT
    p.contest_id,
    p.participant_id,
    p.display_name,
    count(a.answer_id) FILTER (WHERE a.answered_at IS NOT NULL) AS answered,
    round(avg(a.speed_ratio), 2)                                AS avg_speed_ratio,
    speed_tag_for_ratio(round(avg(a.speed_ratio), 2))           AS overall_speed_tag
FROM history_participants p
LEFT JOIN history_answers a USING (contest_id, participant_id)
GROUP BY p.contest_id, p.participant_id, p.display_name;

COMMIT;

ANALYZE;

-- ============================================================
-- INSERT AN ANSWER (the app must pass contest_month):
--   INSERT INTO history_answers
--       (contest_month, contest_id, participant_id, question_id, displayed_at)
--   VALUES (date_trunc('month', $started_at AT TIME ZONE 'UTC')::date,
--           $contest_id, $participant_id, $question_id, now());
--
-- ARCHIVE OR DROP AN OLD MONTH (not inside a transaction block):
--   ALTER TABLE history_answers DETACH PARTITION history_answers_2026_10 CONCURRENTLY;
--   -- then pg_dump it to cold storage and DROP TABLE history_answers_2026_10;
-- ============================================================
