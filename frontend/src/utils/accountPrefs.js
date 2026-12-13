/*
  Per-account preferences, kept in this browser under the signed-in user's id, so two organisers who share a
  computer do not get each other's settings. Nothing here is sent to the server.

    remember   true  -> new contests start with the settings used last time
    defaults   the last multi-device contest setup (never the PIN or the name)
    lastMode   'single' | 'multi', the kind of contest created last
    testTimer  the last timer chosen on the test welcome page { timing, minutes, seconds }
    marksPerQuestion  marks a right written answer is worth in the grading review
*/
const PREFIX = 'bb_account:';
export const ACCOUNT_DEFAULTS = { remember: true, defaults: null, lastMode: null, testTimer: null, marksPerQuestion: 10 };
const DEFAULT_KEYS = ['contestType', 'maxParticipants', 'teamSize', 'teamNames', 'otherTeamCanAnswer', 'lockTeammates', 'autoAdvance', 'smartGrading'];

export const accountKey = (user) => PREFIX + String(user?.id ?? user?.email ?? 'guest');

export function readAccount(user) {
  try {
    const raw = localStorage.getItem(accountKey(user));
    return raw ? { ...ACCOUNT_DEFAULTS, ...JSON.parse(raw) } : { ...ACCOUNT_DEFAULTS };
  } catch {
    return { ...ACCOUNT_DEFAULTS };
  }
}

export function writeAccount(user, patch) {
  const next = { ...readAccount(user), ...patch };
  try {
    localStorage.setItem(accountKey(user), JSON.stringify(next));
  } catch {
    /* storage unavailable: the choice lasts until the page closes */
  }
  return next;
}

// Short parts for showing what the next contest will start with: { mode, type, size } or null when nothing is saved.
export function usualParts(prefs) {
  if (!prefs || (!prefs.defaults && !prefs.lastMode)) return null;
  const d = prefs.defaults || {};
  const type = d.contestType === 'test' ? 'Test' : d.contestType === 'versus' ? 'Versus' : '';
  const size = d.contestType === 'test' ? (d.maxParticipants ? `up to ${d.maxParticipants} players` : '') : d.teamSize ? `teams of ${d.teamSize}` : '';
  return { mode: prefs.lastMode || 'multi', type: prefs.lastMode === 'single' ? '' : type, size: prefs.lastMode === 'single' ? '' : size };
}

// Only the settings worth remembering, and only values of the right shape.
export function pickDefaults(setup) {
  const out = {};
  DEFAULT_KEYS.forEach((key) => {
    if (setup && setup[key] !== undefined) out[key] = Array.isArray(setup[key]) ? [...setup[key]] : setup[key];
  });
  return out;
}
