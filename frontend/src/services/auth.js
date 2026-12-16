import { clearCache } from '../store/cache';
import { api, ApiError, tokenStore } from './api';
import { useMockApi } from '../config/env';
import { nameFromEmail } from '../utils/validators';
import { readAuthResponse } from '../utils/readAuthResponse';
import { currentSource } from './track';

const SESSION_KEY = 'bb_session';

// Match these paths to your backend. If it mounts routes under a prefix such as /api,
// put the prefix in VITE_API_URL (http://localhost:5000/api) instead of changing these.
const PATHS = {
  login: '/auth/login',
  signup: '/auth/signup',
  forgot: '/auth/forgot-password',
  google: '/auth/google',
};

// The field your backend reads the Google token from. Rename if it expects another name.
const GOOGLE_TOKEN_FIELD = 'idToken';

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function loadSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveSession(user) {
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify(user));
  } catch {
    /* storage unavailable */
  }
}

export function clearSession() {
  clearCache(); // nothing from one account may show for the next
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch {
    /* storage unavailable */
  }
  tokenStore.clear();
}

// Turns the server reply into a signed-in user, or explains what was missing.
function finishAuth(data, email) {
  const result = readAuthResponse(data, email);
  if (!result) {
    throw new ApiError(
      'Signed in, but the server reply has no token or user details. Check the response in src/utils/readAuthResponse.js.',
      0,
    );
  }
  clearCache();
  if (result.token) tokenStore.set(result.token);
  if (result.refreshToken) tokenStore.setRefresh(result.refreshToken);
  return result.user;
}

export async function login({ email, password }) {
  if (useMockApi) {
    await pause(400);
    // Demo only: any valid email and password is accepted.
    return { name: nameFromEmail(email), email, createdAt: new Date().toISOString() };
  }
  return finishAuth(await api.post(PATHS.login, { email, password }), email);
}

// `consent` is { version, acceptedAt }: kept in this browser only. The API has no consent field.
export async function signup({ name, email, password, consent }) {
  if (useMockApi) {
    await pause(400);
    return { name, email, consent, createdAt: new Date().toISOString() };
  }
  // utm_source (from the link the person came through) is stored with the new account for the sign-up reports.
  const source = currentSource();
  const user = finishAuth(await api.post(PATHS.signup, { name, email, password, ...(source ? { utm_source: source } : {}) }), email);
  return { ...user, name: user.name || name, consent };
}

export async function forgotPassword({ email }) {
  if (useMockApi) {
    await pause(400);
    return {};
  }
  return api.post(PATHS.forgot, { email });
}

// `credential` is the signed Google ID token from the Google pop-up.
// `consent` is { version, acceptedAt }, kept in this browser only. The API takes just { idToken }.
export async function googleLogin({ credential, consent }) {
  if (useMockApi) {
    await pause(400);
    return { name: 'Google User', email: 'google.user@example.com', consent, createdAt: new Date().toISOString() };
  }
  const source = currentSource();
  const data = await api.post(PATHS.google, { [GOOGLE_TOKEN_FIELD]: credential, ...(source ? { utm_source: source } : {}) });
  return { ...finishAuth(data, ''), consent };
}

