const { OAuth2Client } = require('google-auth-library');
const { env } = require('../../config/env');
const { query, withTransaction } = require('../../db/pool');
const { AppError } = require('../../utils/AppError');
const { hashPassword, verifyPassword, randomToken, sha256 } = require('../../utils/password');
const { signAccessToken, signRefreshToken, verifyRefreshToken } = require('../../utils/tokens');
const { sendPasswordResetEmail } = require('../../utils/mailer');
const { cleanSource, recordEventSafe } = require('../track/events');

const USER_COLS = `user_id, email, password, name, avatar_url, auth_provider, google_id,
  question_quota, question_count, token_version, role, created_at`;

const publicUser = (u) => ({
  id: u.user_id,
  name: u.name,
  email: u.email,
  avatarUrl: u.avatar_url,
  authProvider: u.auth_provider,
  hasPassword: Boolean(u.password),
  role: u.role,                       // 'user' | 'super_admin'
  questionQuota: u.question_quota,
  questionCount: u.question_count,
  createdAt: u.created_at,
});

const session = (u) => ({
  user: publicUser(u),
  accessToken: signAccessToken(u),
  refreshToken: signRefreshToken(u),
});

async function signup({ name, email, password, utmSource }) {
  const hash = await hashPassword(password);
  const source = cleanSource(utmSource);
  try {
    const { rows } = await query(
      `INSERT INTO users (email, password, name, signup_source, last_login_at, last_active_at)
       VALUES ($1, $2, $3, $4, now(), now()) RETURNING ${USER_COLS}`,
      [email, hash, name, source],
    );
    recordEventSafe({ event: 'signup_done', userId: rows[0].user_id, source });
    return session(rows[0]);
  } catch (err) {
    if (err.code === '23505') throw new AppError(409, 'An account with this email already exists', 'EMAIL_TAKEN');
    throw err;
  }
}

async function login({ email, password }) {
  const { rows } = await query(`SELECT ${USER_COLS} FROM users WHERE lower(email) = $1`, [email]);
  const user = rows[0];
  // Same message for "no such user", "Google-only account" and "wrong password".
  if (!user || !(await verifyPassword(password, user.password))) {
    throw new AppError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
  }
  await query('UPDATE users SET last_login_at = now(), last_active_at = now() WHERE user_id = $1', [user.user_id]);
  return session(user);
}

async function refresh(refreshToken) {
  let claims;
  try {
    claims = verifyRefreshToken(refreshToken);
  } catch {
    throw new AppError(401, 'Invalid or expired refresh token', 'INVALID_REFRESH');
  }
  const { rows } = await query(`SELECT ${USER_COLS} FROM users WHERE user_id = $1`, [claims.id]);
  const user = rows[0];
  if (!user || user.token_version !== claims.tokenVersion) {
    throw new AppError(401, 'Refresh token is no longer valid', 'INVALID_REFRESH');
  }
  await query('UPDATE users SET last_active_at = now() WHERE user_id = $1', [user.user_id]);
  return session(user);
}

/** Invalidates every refresh token of the user (log out everywhere). */
async function logoutAll(userId) {
  await query('UPDATE users SET token_version = token_version + 1 WHERE user_id = $1', [userId]);
}

async function forgotPassword(email) {
  const { rows } = await query('SELECT user_id, email FROM users WHERE lower(email) = $1', [email]);
  const user = rows[0];
  if (!user) return; // never reveal whether the email exists

  const token = randomToken(32);
  await withTransaction(async (db) => {
    await db.query('UPDATE password_resets SET used_at = now() WHERE user_id = $1 AND used_at IS NULL', [user.user_id]);
    await db.query(
      `INSERT INTO password_resets (user_id, token_hash, expires_at)
       VALUES ($1, $2, now() + make_interval(mins => $3))`,
      [user.user_id, sha256(token), env.PASSWORD_RESET_EXPIRES_MIN],
    );
  });
  const link = `${env.CLIENT_URL.replace(/\/$/, '')}${env.RESET_PASSWORD_PATH}?token=${token}`;
  await sendPasswordResetEmail(user.email, link);
}

async function resetPassword({ token, password }) {
  const hash = await hashPassword(password);
  await withTransaction(async (db) => {
    const { rows } = await db.query(
      `SELECT reset_id, user_id FROM password_resets
        WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now()
        FOR UPDATE`,
      [sha256(token)],
    );
    if (!rows[0]) throw new AppError(400, 'Reset link is invalid or has expired', 'INVALID_RESET');
    await db.query(
      `UPDATE users SET password = $2, token_version = token_version + 1, updated_at = now() WHERE user_id = $1`,
      [rows[0].user_id, hash],
    );
    await db.query('UPDATE password_resets SET used_at = now() WHERE user_id = $1 AND used_at IS NULL', [rows[0].user_id]);
  });
}

let googleClient = null;

/** The frontend obtains a Google ID token (Google Identity Services) and posts it here. */
async function googleLogin(idToken, utmSource) {
  if (!env.GOOGLE_CLIENT_ID) throw new AppError(501, 'Google sign-in is not configured', 'OAUTH_DISABLED');
  googleClient ??= new OAuth2Client(env.GOOGLE_CLIENT_ID);

  let payload;
  try {
    const ticket = await googleClient.verifyIdToken({ idToken, audience: env.GOOGLE_CLIENT_ID });
    payload = ticket.getPayload();
  } catch {
    throw new AppError(401, 'Invalid Google token', 'INVALID_GOOGLE_TOKEN');
  }
  if (!payload?.email || !payload.email_verified) {
    throw new AppError(401, 'Google account email is not verified', 'INVALID_GOOGLE_TOKEN');
  }

  const email = payload.email.toLowerCase();
  const found = await query(`SELECT ${USER_COLS} FROM users WHERE google_id = $1 OR lower(email) = $2`, [payload.sub, email]);
  let user = found.rows.find((u) => u.google_id === payload.sub) ?? found.rows[0];
  let created = false;

  if (user) {
    if (user.google_id !== payload.sub) {
      // Existing password account: Google verified the same email, so link it.
      const upd = await query(
        `UPDATE users SET google_id = $2, avatar_url = COALESCE(avatar_url, $3), updated_at = now()
          WHERE user_id = $1 RETURNING ${USER_COLS}`,
        [user.user_id, payload.sub, payload.picture ?? null],
      );
      user = upd.rows[0];
    }
  } else {
    const ins = await query(
      `INSERT INTO users (email, name, auth_provider, google_id, avatar_url, signup_source)
       VALUES ($1, $2, 'google', $3, $4, $5) RETURNING ${USER_COLS}`,
      [email, (payload.name || email.split('@')[0]).slice(0, 100), payload.sub, payload.picture ?? null, cleanSource(utmSource)],
    );
    user = ins.rows[0];
    created = true;
  }
  await query('UPDATE users SET last_login_at = now(), last_active_at = now() WHERE user_id = $1', [user.user_id]);
  if (created) recordEventSafe({ event: 'signup_done', userId: user.user_id, source: cleanSource(utmSource) });
  return session(user);
}

module.exports = { USER_COLS, publicUser, session, signup, login, refresh, logoutAll, forgotPassword, resetPassword, googleLogin };
