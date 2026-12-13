-- 005: a contest keeps its own copy of every question it used.
-- Editing (or deleting) a question in the user's inventory must never change an old contest's history.
-- Safe to run more than once.

ALTER TABLE history_questions
    ADD COLUMN IF NOT EXISTS question_text   TEXT,
    ADD COLUMN IF NOT EXISTS question_type   TEXT,
    ADD COLUMN IF NOT EXISTS difficulty      TEXT,
    ADD COLUMN IF NOT EXISTS category        TEXT,
    ADD COLUMN IF NOT EXISTS option_a        TEXT,
    ADD COLUMN IF NOT EXISTS option_b        TEXT,
    ADD COLUMN IF NOT EXISTS option_c        TEXT,
    ADD COLUMN IF NOT EXISTS option_d        TEXT,
    ADD COLUMN IF NOT EXISTS correct_answer  TEXT;

-- Contests that already exist: copy what the question looks like right now (the best we can do for old rows).
UPDATE history_questions hq
   SET question_text = q.question_text, question_type = q.question_type, difficulty = q.difficulty,
       category = q.category, option_a = q.option_a, option_b = q.option_b, option_c = q.option_c,
       option_d = q.option_d, correct_answer = q.correct_answer
  FROM questions q
 WHERE q.question_id = hq.question_id AND hq.question_text IS NULL;

ALTER TABLE history_questions ALTER COLUMN question_text SET NOT NULL;
ALTER TABLE history_questions ALTER COLUMN question_type SET NOT NULL;
ALTER TABLE history_questions ALTER COLUMN correct_answer SET NOT NULL;
