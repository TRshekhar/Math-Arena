import { loadSession } from './auth';
import { mutatingSync } from '../store/cache';

/*
  Questions kept only on this device (browser). They are not uploaded, so they do not use
  the account's question limit. Upload them later, or they upload on their own when you
  use them in a contest. Clearing the browser's site data removes them.
*/

const keyFor = () => {
  const session = loadSession();
  return `bb_local_questions:${session?.id ?? session?.email ?? 'guest'}`;
};

function read() {
  try {
    return JSON.parse(localStorage.getItem(keyFor())) || [];
  } catch {
    return [];
  }
}

function write(list) {
  try {
    localStorage.setItem(keyFor(), JSON.stringify(list));
  } catch {
    /* storage unavailable */
  }
}

export const isLocalId = (id) => typeof id === 'string' && id.startsWith('local-');

export function listLocal() {
  return read();
}

function addLocalRaw(body) {
  const item = {
    ...body,
    id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    createdAt: new Date().toISOString(),
  };
  write([item, ...read()]);
  return item;
}

function updateLocalRaw(id, patch) {
  const list = read().map((item) => (item.id === id ? { ...item, ...patch } : item));
  write(list);
  return list.find((item) => item.id === id);
}

function removeLocalRaw(id) {
  write(read().filter((item) => item.id !== id));
}

export const addLocal = mutatingSync(addLocalRaw, 'questions');

export const updateLocal = mutatingSync(updateLocalRaw, 'questions');

export const removeLocal = mutatingSync(removeLocalRaw, 'questions');
