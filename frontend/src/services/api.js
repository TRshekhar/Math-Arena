import { apiUrl } from '../config/env';

const TOKEN_KEY = 'bb_token';
const REFRESH_KEY = 'bb_refresh';

// Your backend's refresh route. It receives { refreshToken } and returns a new accessToken
// (and optionally a new refreshToken) in the same { success, data } shape as login.
export const REFRESH_PATH = '/auth/refresh';

export const tokenStore = {
  get() {
    try {
      return localStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  },
  set(token) {
    try {
      localStorage.setItem(TOKEN_KEY, token);
    } catch {
      /* storage unavailable */
    }
  },
  clear() {
    try {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(REFRESH_KEY);
    } catch {
      /* storage unavailable */
    }
  },
  getRefresh() {
    try {
      return localStorage.getItem(REFRESH_KEY);
    } catch {
      return null;
    }
  },
  setRefresh(token) {
    try {
      localStorage.setItem(REFRESH_KEY, token);
    } catch {
      /* storage unavailable */
    }
  },
};

// AuthContext registers this so a failed refresh sends the person back to Log in.
let sessionExpiredHandler = () => {};
export function onSessionExpired(handler) {
  sessionExpiredHandler = handler;
}

// One refresh at a time: several requests that fail together share the same attempt.
let refreshing = null;
export function refreshAccessToken() {
  if (refreshing) return refreshing;
  const refreshToken = tokenStore.getRefresh();
  if (!refreshToken) return Promise.resolve(false);

  refreshing = fetch(`${apiUrl}${REFRESH_PATH}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken }),
  })
    .then(async (response) => {
      if (!response.ok) return false;
      const json = await response.json().catch(() => ({}));
      const body = json.data && typeof json.data === 'object' ? json.data : json;
      const access = body.accessToken || body.token;
      if (!access) return false;
      tokenStore.set(access);
      if (body.refreshToken) tokenStore.setRefresh(body.refreshToken);
      return true;
    })
    .catch(() => false)
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

async function request(path, { method = 'GET', body } = {}, retried = false) {
  const headers = { 'Content-Type': 'application/json' };
  const token = tokenStore.get();
  if (token) headers.Authorization = `Bearer ${token}`;

  let response;
  try {
    response = await fetch(`${apiUrl}${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError('Cannot reach the server. Check your connection and try again.', 0);
  }

  const data = await response.json().catch(() => ({}));

  // Expired access token: get a new one with the refresh token, then repeat the request once.
  // Log in, sign up and Google sign-in are skipped, because a 401 there means wrong details.
  if (response.status === 401 && !retried && !path.startsWith('/auth/')) {
    if (await refreshAccessToken()) return request(path, { method, body }, true);
    tokenStore.clear();
    sessionExpiredHandler();
    throw new ApiError('Your session has ended. Log in again.', 401);
  }

  if (!response.ok) {
    // Backends name the message differently: message, error, or a list of errors.
    const first = Array.isArray(data.errors) ? data.errors[0] : data.errors;
    const detail =
      data.message ||
      (typeof data.error === 'string' ? data.error : data.error?.message) ||
      (typeof first === 'string' ? first : first?.message);
    if (import.meta.env.DEV) console.error(`API ${method} ${path} -> ${response.status}`, data);
    throw new ApiError(detail || 'Something went wrong. Try again.', response.status);
  }
  return data;
}

export const api = {
  get: (path) => request(path),
  post: (path, body) => request(path, { method: 'POST', body }),
  put: (path, body) => request(path, { method: 'PUT', body }),
  patch: (path, body) => request(path, { method: 'PATCH', body }),
  del: (path) => request(path, { method: 'DELETE' }),
};
