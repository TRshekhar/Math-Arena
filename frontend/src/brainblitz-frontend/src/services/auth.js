import { api, ApiError, tokenStore } from './api';
import { apiUrl, useMockApi } from '../config/env';
import { nameFromEmail } from '../utils/validators';
import { readAuthResponse } from '../utils/readAuthResponse';

const SESSION_KEY = 'bb_session';

// Match these paths to your backend. If it mounts routes under a prefix such as /api,
// put the prefix in VITE_API_URL (http://localhost:5000/api) instead of changing these.
const PATHS = {
  login: '/auth/login',
  signup: '/auth/signup',
  forgot: '/auth/forgot-password',
};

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
  if (result.token) tokenStore.set(result.token);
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

// `consent` is { version, acceptedAt }: saved so you can show which policy was accepted.
export async function signup({ name, email, password, consent }) {
  if (useMockApi) {
    await pause(400);
    return { name, email, consent, createdAt: new Date().toISOString() };
  }
  const user = finishAuth(await api.post(PATHS.signup, { name, email, password, consent }), email);
  return { ...user, name: user.name || name, consent };
}

export async function forgotPassword({ email }) {
  if (useMockApi) {
    await pause(400);
    return {};
  }
  return api.post(PATHS.forgot, { email });
}

// Where the "Continue with Google" button goes. Adjust to your backend OAuth route.
export function oauthUrl(provider) {
  return `${apiUrl}/auth/${provider}`;
}
