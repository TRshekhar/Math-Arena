-- ============================================================
-- Runs every seed file in the correct order.
-- Run from the folder that contains the seed files:
--   psql -U <user> -d brainblitz -f run_seeds.sql
--
-- Prerequisites (already applied): schema_postgres.sql,
--   001_soft_delete.sql, 002_partition_answers.sql
-- ============================================================

\set ON_ERROR_STOP on

\ir seed_01_users.sql
\ir seed_02_questions.sql
\ir seed_03_history.sql
\ir seed_04_history_questions.sql
\ir seed_05_history_participants.sql
\ir seed_06_history_answers.sql