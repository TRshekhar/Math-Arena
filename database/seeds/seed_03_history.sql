-- ============================================================
-- Seed 03: history  (2 sample finished contests hosted by the teacher)
--   Contest A: versus, 2 teams,        started 2026-10-20 10:00 UTC
--   Contest B: test,   3 students,     started 2026-10-25 09:30 UTC
-- Requires: seed_01_users.sql
-- Safe to re-run: a contest with the same host and start time is skipped.
-- The later seed files find these contests by (host, started_at).
-- ============================================================

INSERT INTO history (user_id, contest_type, num_participants, status, started_at, ended_at, winner)
SELECT u.user_id, v.contest_type, v.num_participants, v.status,
       v.started_at::timestamptz, v.ended_at::timestamptz, v.winner
  FROM users u
 CROSS JOIN (VALUES
    ('versus', 2, 'finished', '2026-10-20 10:00:00+00', '2026-10-20 10:06:00+00', 'Team Alpha'),
    ('test',   3, 'finished', '2026-10-25 09:30:00+00', '2026-10-25 09:35:00+00', NULL)
 ) AS v(contest_type, num_participants, status, started_at, ended_at, winner)
 WHERE u.email = 'teacher@brainblitz.dev'
   AND NOT EXISTS (
        SELECT 1 FROM history h
         WHERE h.user_id = u.user_id AND h.started_at = v.started_at::timestamptz
   );
