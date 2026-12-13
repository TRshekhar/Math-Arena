-- ============================================================
-- Seed 04: history_questions  (which questions each sample contest used)
--   Contest A (versus): 5 questions. Question 4 got +15 seconds mid-contest.
--   Contest B (test):   4 questions.
-- Default and ideal times are copied (snapshotted) from the questions table.
-- Requires: seed_02_questions.sql, seed_03_history.sql
-- Safe to re-run.
-- ============================================================

INSERT INTO history_questions (
    contest_id, question_id, position,
    default_time_seconds, ideal_time_seconds,
    extended_seconds, extension_count, last_extended_at
)
SELECT h.contest_id, q.question_id, v.position,
       q.default_time_seconds, q.ideal_time_seconds,
       v.extended_seconds, v.extension_count,
       h.started_at + make_interval(secs => v.extended_at_offset)
  FROM (VALUES
    -- contest_start,            question_text,                                                    position, +sec, count, extended at (sec after start)
    ('2026-10-20 10:00:00+00', 'What is 12 x 12?',                                                  1,  0, 0, NULL),
    ('2026-10-20 10:00:00+00', 'Solve for x: 2x + 6 = 18',                                          2,  0, 0, NULL),
    ('2026-10-20 10:00:00+00', 'What is the hypotenuse of a right triangle with legs 6 and 8?',     3,  0, 0, NULL),
    ('2026-10-20 10:00:00+00', 'What is the derivative of x^3?',                                    4, 15, 1, 175),
    ('2026-10-20 10:00:00+00', 'What is log2(32)?',                                                 5,  0, 0, NULL),

    ('2026-10-25 09:30:00+00', 'What is 15% of 200?',                                               1,  0, 0, NULL),
    ('2026-10-25 09:30:00+00', 'Evaluate: 7 + 3 x (8 - 2)^2 / 4',                                   2,  0, 0, NULL),
    ('2026-10-25 09:30:00+00', 'What is the area of a circle with radius 7? (use pi = 22/7)',       3,  0, 0, NULL),
    ('2026-10-25 09:30:00+00', 'Evaluate the integral of 3x^2 dx from 0 to 2',                      4,  0, 0, NULL)
  ) AS v(contest_start, question_text, position, extended_seconds, extension_count, extended_at_offset)
  JOIN users u     ON u.email = 'teacher@brainblitz.dev'
  JOIN history h   ON h.user_id = u.user_id AND h.started_at = v.contest_start::timestamptz
  JOIN questions q ON q.user_id = u.user_id AND q.question_text = v.question_text
ON CONFLICT (contest_id, question_id) DO NOTHING;
