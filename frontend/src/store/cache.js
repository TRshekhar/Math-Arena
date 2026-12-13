/*
  A small Redux-style store for server data. One state object, changed only by actions through a reducer.
  Screens read from it first, so opening Home, History or Profile again does not hit the server
  when the data is still fresh. Saving something calls invalidate(), which makes the next read fetch again.

    cached(key, loader, { ttl, force })   returns data, from the store when it is fresh
    peek(key)                             { data, fresh } for a key, or null
    invalidate('questions', 'history')    drops every key that starts with these names
    clearCache()                          drops everything (sign in, sign out)
*/

export const DEFAULT_TTL = 60_000; // one minute

const initial = { entries: {} }; // key -> { data, at }

function reducer(state, action) {
  switch (action.type) {
    case 'cache/set':
      return { entries: { ...state.entries, [action.key]: { data: action.data, at: action.at } } };
    case 'cache/invalidate': {
      const entries = Object.fromEntries(Object.entries(state.entries).filter(([key]) => !action.prefixes.some((p) => key.startsWith(p))));
      return { entries };
    }
    case 'cache/clear':
      return initial;
    default:
      return state;
  }
}

let state = initial;
const listeners = new Set();
const inflight = new Map(); // key -> Promise, so two screens asking at once make one request
let epoch = 0; // bumped on every invalidate, so a reply that was already in flight is not stored

function dispatch(action) {
  state = reducer(state, action);
  listeners.forEach((listener) => listener());
}

export const getState = () => state;
export const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export function peek(key, ttl = DEFAULT_TTL) {
  const entry = state.entries[key];
  if (!entry) return null;
  return { data: entry.data, fresh: Date.now() - entry.at < ttl };
}

export function cached(key, loader, { ttl = DEFAULT_TTL, force = false } = {}) {
  const hit = peek(key, ttl);
  if (hit?.fresh && !force) return Promise.resolve(hit.data);
  if (inflight.has(key)) return inflight.get(key);

  const started = epoch;
  const request = loader()
    .then((data) => {
      if (started === epoch) dispatch({ type: 'cache/set', key, data, at: Date.now() });
      return data;
    })
    .finally(() => inflight.delete(key));
  inflight.set(key, request);
  return request;
}

export function invalidate(...prefixes) {
  epoch += 1;
  prefixes.forEach((prefix) => {
    for (const key of inflight.keys()) if (key.startsWith(prefix)) inflight.delete(key);
  });
  dispatch({ type: 'cache/invalidate', prefixes });
}

export function clearCache() {
  epoch += 1;
  inflight.clear();
  dispatch({ type: 'cache/clear' });
}

// Wraps a saving function so the stored copies it makes out of date are dropped afterwards, even when it fails.
export const mutating = (fn, ...prefixes) => async (...args) => {
  try {
    return await fn(...args);
  } finally {
    invalidate(...prefixes);
  }
};
export const mutatingSync = (fn, ...prefixes) => (...args) => {
  const result = fn(...args);
  invalidate(...prefixes);
  return result;
};
