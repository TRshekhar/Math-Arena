const { query } = require('../../db/pool');
const { AppError } = require('../../utils/AppError');
const { hashPassword, verifyPassword } = require('../../utils/password');
const { USER_COLS, publicUser, session } = require('../auth/auth.service');

async function getUserRow(userId) {
  const { rows } = await query(`SELECT ${USER_COLS} FROM users WHERE user_id = $1`, [userId]);
  if (!rows[0]) throw new AppError(404, 'User not found', 'NOT_FOUND');
  return rows[0];
}

async function getProfile(userId) {
  const user = await getUserRow(userId);
  const { rows } = await query(
    `SELECT count(*) FILTER (WHERE status = 'finished') AS finished,
            count(*) FILTER (WHERE status IN ('scheduled', 'live')) AS open
       FROM history WHERE user_id = $1`,
    [userId],
  );
  return { ...publicUser(user), stats: { contestsHosted: rows[0].finished, contestsOpen: rows[0].open } };
}

/** Changing the email of a password account needs the current password. */
async function updateProfile(userId, { name, avatarUrl, email, currentPassword }) {
  const user = await getUserRow(userId);

  if (email !== undefined && email !== user.email.toLowerCase()) {
    if (user.auth_provider !== 'local') {
      throw new AppError(409, 'The email of a Google account cannot be changed here', 'EMAIL_LOCKED');
    }
    if (!currentPassword || !(await verifyPassword(currentPassword, user.password))) {
      throw new AppError(403, 'Current password is required to change email', 'WRONG_PASSWORD');
    }
  }

  try {
    const { rows } = await query(
      `UPDATE users
          SET name = COALESCE($2, name),
              avatar_url = CASE WHEN $3::boolean THEN $4 ELSE avatar_url END,
              email = COALESCE($5, email),
              updated_at = now()
        WHERE user_id = $1
        RETURNING ${USER_COLS}`,
      [userId, name ?? null, avatarUrl !== undefined, avatarUrl ?? null, email ?? null],
    );
    return publicUser(rows[0]);
  } catch (err) {
    if (err.code === '23505') throw new AppError(409, 'That email is already in use', 'EMAIL_TAKEN');
    throw err;
  }
}

/** Accounts without a password (Google) may set one without giving a current password. */
async function changePassword(userId, { currentPassword, newPassword }) {
  const user = await getUserRow(userId);
  if (user.password && !(await verifyPassword(currentPassword ?? '', user.password))) {
    throw new AppError(403, 'Current password is incorrect', 'WRONG_PASSWORD');
  }
  const hash = await hashPassword(newPassword);
  const { rows } = await query(
    `UPDATE users SET password = $2, token_version = token_version + 1, updated_at = now()
      WHERE user_id = $1 RETURNING ${USER_COLS}`,
    [userId, hash],
  );
  return session(rows[0]); // fresh tokens; old refresh tokens are now invalid
}

module.exports = { getProfile, updateProfile, changePassword };
