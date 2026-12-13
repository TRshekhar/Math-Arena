// Smart answer matching, per contest. The server keeps it in the contest's settings when it supports that;
// this browser also remembers it, so the History review and single-screen contests know how the contest was run.
const KEY = 'bb_grading:';

// Only the "off" case is stored; a contest with nothing stored used smart matching.
export function saveGrading(contestId, smart) {
  if (contestId == null) return;
  try {
    if (smart === false) localStorage.setItem(KEY + contestId, 'off');
    else localStorage.removeItem(KEY + contestId);
  } catch {
    /* storage can be blocked; the setting then only lives on the server */
  }
}

export function readGrading(contestId) {
  try {
    return localStorage.getItem(KEY + contestId) !== 'off';
  } catch {
    return true;
  }
}

// settings.smartGrading from the server wins; otherwise what this browser remembers.
export function smartGradingOf(settings, contestId) {
  if (typeof settings?.smartGrading === 'boolean') return settings.smartGrading;
  return readGrading(contestId);
}
