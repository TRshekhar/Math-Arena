-- ============================================================
-- Seed 06: history_answers  (every participant's answer to every question)
-- Requires: seed_04_history_questions.sql, seed_05_history_participants.sql
--           AND migration 002 (monthly partitions: contest_month column).
--
-- Columns in the list below:
--   shown_at_sec : seconds after the contest start when the question appeared
--   took_ms      : milliseconds the student took to answer (NULL = timed out)
-- displayed_at / answered_at are built from these. response_time_ms,
-- speed_ratio and speed_tag are filled in automatically by the trigger.
-- Safe to re-run.
-- ============================================================

INSERT INTO history_answers (
    contest_month, contest_id, participant_id, question_id,
    displayed_at, answered_at, selected_answer, is_correct
)
SELECT date_trunc('month', h.started_at AT TIME ZONE 'UTC')::date,
       h.contest_id, p.participant_id, q.question_id,
       h.started_at + make_interval(secs => v.shown_at_sec),
       CASE WHEN v.took_ms IS NULL THEN NULL
            ELSE h.started_at + make_interval(secs => v.shown_at_sec)
                 + v.took_ms * INTERVAL '1 millisecond'
       END,
       v.selected_answer,
       v.is_correct
  FROM (VALUES
    -- ===== Contest A (versus) =====
    -- contest_start, participant, question_text, shown_at_sec, took_ms, selected, correct
    ('2026-10-20 10:00:00+00', 'Team Alpha', 'What is 12 x 12?', 10,  4200, 'B', true),
    ('2026-10-20 10:00:00+00', 'Team Beta',  'What is 12 x 12?', 10,  9000, 'A', false),

    ('2026-10-20 10:00:00+00', 'Team Alpha', 'Solve for x: 2x + 6 = 18', 60,  7000, 'B', true),
    ('2026-10-20 10:00:00+00', 'Team Beta',  'Solve for x: 2x + 6 = 18', 60,  NULL, NULL, NULL),

    ('2026-10-20 10:00:00+00', 'Team Alpha', 'What is the hypotenuse of a right triangle with legs 6 and 8?', 110, 25000, 'C', false),
    ('2026-10-20 10:00:00+00', 'Team Beta',  'What is the hypotenuse of a right triangle with legs 6 and 8?', 110, 14000, 'B', true),

    ('2026-10-20 10:00:00+00', 'Team Alpha', 'What is the derivative of x^3?', 170, 38000, 'B', true),
    ('2026-10-20 10:00:00+00', 'Team Beta',  'What is the derivative of x^3?', 170,  NULL, NULL, NULL),

    ('2026-10-20 10:00:00+00', 'Team Alpha', 'What is log2(32)?', 240,  9000, 'D', false),
    ('2026-10-20 10:00:00+00', 'Team Beta',  'What is log2(32)?', 240, 22000, 'B', true),

    -- ===== Contest B (test) =====
    ('2026-10-25 09:30:00+00', 'Aarav', 'What is 15% of 200?', 5,  3500, 'C', true),
    ('2026-10-25 09:30:00+00', 'Diya',  'What is 15% of 200?', 5,  8000, 'C', true),
    ('2026-10-25 09:30:00+00', 'Kabir', 'What is 15% of 200?', 5, 19000, 'B', false),

    ('2026-10-25 09:30:00+00', 'Aarav', 'Evaluate: 7 + 3 x (8 - 2)^2 / 4', 35, 28000, '34', true),
    ('2026-10-25 09:30:00+00', 'Diya',  'Evaluate: 7 + 3 x (8 - 2)^2 / 4', 35, 44000, '34', true),
    ('2026-10-25 09:30:00+00', 'Kabir', 'Evaluate: 7 + 3 x (8 - 2)^2 / 4', 35, 41000, '34', true),

    ('2026-10-25 09:30:00+00', 'Aarav', 'What is the area of a circle with radius 7? (use pi = 22/7)', 110,  6000, 'B', true),
    ('2026-10-25 09:30:00+00', 'Diya',  'What is the area of a circle with radius 7? (use pi = 22/7)', 110, 12000, 'B', true),
    ('2026-10-25 09:30:00+00', 'Kabir', 'What is the area of a circle with radius 7? (use pi = 22/7)', 110, 24000, 'A', false),

    ('2026-10-25 09:30:00+00', 'Aarav', 'Evaluate the integral of 3x^2 dx from 0 to 2', 140, 30000, '8', true),
    ('2026-10-25 09:30:00+00', 'Diya',  'Evaluate the integral of 3x^2 dx from 0 to 2', 140, 85000, '8', true),
    ('2026-10-25 09:30:00+00', 'Kabir', 'Evaluate the integral of 3x^2 dx from 0 to 2', 140,  NULL, NULL, NULL)
  ) AS v(contest_start, participant_name, question_text, shown_at_sec, took_ms, selected_answer, is_correct)
  JOIN users u                ON u.email = 'teacher@brainblitz.dev'
  JOIN history h              ON h.user_id = u.user_id AND h.started_at = v.contest_start::timestamptz
  JOIN history_participants p ON p.contest_id = h.contest_id AND p.display_name = v.participant_name
  JOIN questions q            ON q.user_id = u.user_id AND q.question_text = v.question_text
ON CONFLICT (participant_id, question_id, contest_month) DO NOTHING;
