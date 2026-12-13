// Helpers that read the backend's replies: { success, data: ... }.
// They accept a few common shapes so a small change on the server does not break the screens.

// { success, data: X } -> X. Anything else is returned as it is.
export function unwrap(response) {
  if (response && typeof response === 'object' && !Array.isArray(response) && 'data' in response) {
    return response.data;
  }
  return response;
}

const LIST_KEYS = ['items', 'results', 'rows', 'history', 'contests', 'questions', 'answers', 'list'];

// A list from { data: [...] } or { data: { items: [...] } } (or contests / questions / ...).
export function toList(response, extraKeys = []) {
  const body = unwrap(response);
  if (Array.isArray(body)) return body;
  if (body && typeof body === 'object') {
    for (const key of [...extraKeys, ...LIST_KEYS]) {
      if (Array.isArray(body[key])) return body[key];
    }
  }
  return [];
}

// One record from { data: {...} } or { data: { contest: {...} } }.
export function toItem(response, keys = []) {
  const body = unwrap(response);
  if (body && typeof body === 'object' && !Array.isArray(body)) {
    for (const key of keys) {
      if (body[key] && typeof body[key] === 'object') return body[key];
    }
  }
  return body && typeof body === 'object' ? body : null;
}

// First value that is present, so one field can come under several names.
export function pick(source, ...paths) {
  for (const path of paths) {
    const value = path.split('.').reduce((current, key) => (current == null ? undefined : current[key]), source);
    if (value !== undefined && value !== null && value !== '') return value;
  }
  return undefined;
}

// '2026-11-08T10:00:00Z' -> '8 Nov'. Text that is not a date is returned unchanged.
export function shortDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}
