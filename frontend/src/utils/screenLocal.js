/*
  Single-screen contests keep their questions and progress on this device only (API.md section 8:
  the server stores the contest summary, not the questions or answers). Everything here is best effort:
  storage can be empty, full or blocked, and play must still work without it.
*/
const key = (kind, id) => `bb_screen_${kind}_${id}`;

function read(kind, id) {
  try {
    const raw = window.localStorage.getItem(key(kind, id));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function write(kind, id, value) {
  try {
    window.localStorage.setItem(key(kind, id), JSON.stringify(value));
  } catch {
    /* nothing to do: the contest still plays */
  }
}

// { name, questionIds, setup, seconds }, saved when the contest is created.
export const saveSnapshot = (id, snapshot) => id && write('setup', id, snapshot);
export const loadSnapshot = (id) => (id ? read('setup', id) : null);

// { index, scores, stats }: how far a live contest got, so a reload carries on from there.
export const saveProgress = (id, progress) => id && write('progress', id, progress);
export const loadProgress = (id) => (id ? read('progress', id) : null);

export function clearLocal(id) {
  if (!id) return;
  try {
    window.localStorage.removeItem(key('setup', id));
    window.localStorage.removeItem(key('progress', id));
  } catch {
    /* ignore */
  }
}
