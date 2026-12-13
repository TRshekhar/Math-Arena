// Returns 'windows', 'macos', 'linux' or null for phones and unknown systems.
export function detectOS() {
  if (typeof navigator === 'undefined') return null;
  const hint = (navigator.userAgentData?.platform || '').toLowerCase();
  const ua = (navigator.userAgent || '').toLowerCase();
  const text = `${hint} ${ua}`;
  if (/android|iphone|ipad|ipod/.test(text)) return null;
  if (text.includes('win')) return 'windows';
  if (text.includes('mac')) return 'macos';
  if (text.includes('linux') || text.includes('x11')) return 'linux';
  return null;
}

export function useOS() {
  return detectOS();
}
