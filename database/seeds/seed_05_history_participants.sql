-- ============================================================
-- Seed 05: history_participants  (teams / students in the sample contests)
--   Contest A (versus): Team Alpha (team 1, score 3), Team Beta (team 2, score 2)
--   Contest B (test):   Aarav 4, Diya 4, Kabir 1
-- Requires: seed_03_history.sql
-- Safe to re-run: a participant with the same name in the same contest is skipped.
-- ============================================================

INSERT INTO history_participants (contest_id, display_name, team, score)
SELECT h.contest_id, v.display_name, v.team, v.score
  FROM (VALUES
    ('2026-10-20 10:00:00+00', 'Team Alpha', 1, 3),
    ('2026-10-20 10:00:00+00', 'Team Beta',  2, 2),

    ('2026-10-25 09:30:00+00', 'Aarav', NULL, 4),
    ('2026-10-25 09:30:00+00', 'Diya',  NULL, 4),
    ('2026-10-25 09:30:00+00', 'Kabir', NULL, 1)
  ) AS v(contest_start, display_name, team, score)
  JOIN users u   ON u.email = 'teacher@brainblitz.dev'
  JOIN history h ON h.user_id = u.user_id AND h.started_at = v.contest_start::timestamptz
 WHERE NOT EXISTS (
        SELECT 1 FROM history_participants p
         WHERE p.contest_id = h.contest_id AND p.display_name = v.display_name
   );
