import { nameFromEmail } from './validators.js';

const TOKEN_KEYS = ['token', 'accessToken', 'access_token', 'jwt'];
const REFRESH_KEYS = ['refreshToken', 'refresh_token'];
const USER_KEYS = ['user', 'profile', 'account'];

/*
  Backends reply in different shapes. This accepts the common ones:
    { token, user }                      { accessToken, user }
    { data: { token, user } }            { success: true, data: { ... } }
    { token, name, email }               (user fields beside the token)
  Returns { token, refreshToken, user } or null when there is neither a token nor a user.
*/
export function readAuthResponse(data, fallbackEmail = '') {
  if (!data || typeof data !== 'object') return null;
  const body = data.data && typeof data.data === 'object' ? data.data : data;

  const token = TOKEN_KEYS.map((key) => body[key]).find(Boolean) || null;
  const refreshToken = REFRESH_KEYS.map((key) => body[key]).find(Boolean) || null;

  let user = USER_KEYS.map((key) => body[key]).find((value) => value && typeof value === 'object') || null;
  if (!user && body.email) {
    // User fields sit next to the token: drop the token keys and keep the rest.
    user = Object.fromEntries(Object.entries(body).filter(([key]) => !TOKEN_KEYS.includes(key) && !REFRESH_KEYS.includes(key)));
  }

  if (!token && !user) return null;

  const email = (user && user.email) || fallbackEmail;
  const name =
    (user && (user.name || user.fullName || user.full_name || user.username)) || nameFromEmail(email) || 'Player';

  // The role can sit beside the user rather than inside it ({ token, role, user }). Keep it either way.
  const role = (user && user.role) || body.role || (data !== body ? data.role : undefined);
  return { token, refreshToken, user: { ...user, name, email, ...(role ? { role } : {}) } };
}
