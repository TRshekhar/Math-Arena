// Reads VITE_ variables once. See .env.example.
const env = import.meta.env;

export const apiUrl = (env.VITE_API_URL || '').replace(/\/$/, '');
export const socketUrl = env.VITE_SOCKET_URL || apiUrl;

// Socket.io lives at the server root, not under /api, so only the origin is used.
const originOf = (value) => {
  try {
    return value ? new URL(value, window.location.origin).origin : '';
  } catch {
    return '';
  }
};
export const socketOrigin = originOf(socketUrl);

// Where players open the join page. The backend serves /join/<code>. Set VITE_JOIN_BASE_URL when it is
// reached through another address (for example a public domain or a tunnel) than the one this app uses.
export const joinBase = (env.VITE_JOIN_BASE_URL || originOf(apiUrl)).replace(/\/$/, '');

// Google sign-in. Use the same client ID your backend checks tokens against.
export const googleClientId = env.VITE_GOOGLE_CLIENT_ID || '';

// With no API URL the app runs on demo data stored in this browser.
export const useMockApi = env.VITE_USE_MOCK_API
  ? env.VITE_USE_MOCK_API === 'true'
  : !apiUrl;
