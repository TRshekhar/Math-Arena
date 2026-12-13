-- ============================================================
-- Seed 01: users
-- Demo login password for BOTH users:  Demo@12345   (DEV ONLY - change or delete in production)
-- Safe to re-run: existing emails are skipped.
-- ============================================================

INSERT INTO users (email, password, name, question_quota)
VALUES
    ('teacher@brainblitz.dev',
     '$2b$12$v8KsfFknyZgx4aOEHmFKl.8gFlF9mYFTsGCjxcrQqzRIQVEAKQGSG',
     'Demo Teacher',
     50),
    ('priya@brainblitz.dev',
     '$2b$12$v8KsfFknyZgx4aOEHmFKl.8gFlF9mYFTsGCjxcrQqzRIQVEAKQGSG',
     'Priya Sharma',
     50)
ON CONFLICT (lower(email)) DO NOTHING;
