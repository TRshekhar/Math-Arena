-- 007: user roles.
--   user        = normal account (default, every existing account)
--   super_admin = platform administrator
-- Safe to run more than once.

ALTER TABLE users ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'user';

ALTER TABLE users DROP CONSTRAINT IF EXISTS chk_users_role;
ALTER TABLE users ADD CONSTRAINT chk_users_role CHECK (role IN ('user', 'super_admin'));

-- Looking up the (few) super admins stays cheap however many users there are.
CREATE INDEX IF NOT EXISTS idx_users_super_admin ON users (user_id) WHERE role = 'super_admin';

-- Make the first super admin by hand (change the email), for example:
--   UPDATE users SET role = 'super_admin' WHERE lower(email) = lower('you@example.com');
-- and to take it back:
--   UPDATE users SET role = 'user' WHERE lower(email) = lower('you@example.com');
