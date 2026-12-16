import { apiUrl, useMockApi } from '../config/env';

/*
  The top of the sign-up funnel (API.md section 9): a website visit, and the moment someone starts signing up.
  The server records "account created" and "first contest" itself, so only these two are sent from here.

  Privacy: the visitor id is random, kept in this browser, and holds no personal data. Nothing is sent when the
  browser asks not to be tracked (Do Not Track or Global Privacy Control), or in demo mode. Failures are ignored.
*/
const VISITOR_KEY = 'bb_visitor';
const SOURCE_KEY = 'bb_source';
const ID_RE = /^[A-Za-z0-9_-]{8,64}$/;
const SOURCE_RE = /^[a-z0-9][a-z0-9_.-]{0,39}$/;

const store = (kind) => {
  try {
    return window[kind];
  } catch {
    return null;
  }
};
const read = (kind, key) => {
  try {
    return store(kind)?.getItem(key) ?? null;
  } catch {
    return null;
  }
};
const write = (kind, key, value) => {
  try {
    store(kind)?.setItem(key, value);
  } catch {
    /* storage blocked: tracking just works less well */
  }
};

const refused = () => useMockApi || !apiUrl || navigator.doNotTrack === '1' || navigator.globalPrivacyControl === true;

function randomId() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => (b % 36).toString(36)).join('');
}

function visitorId() {
  const saved = read('localStorage', VISITOR_KEY);
  if (saved && ID_RE.test(saved)) return saved;
  const id = randomId();
  write('localStorage', VISITOR_KEY, id);
  return id;
}

/*
  Where the visit came from: utm_source in the link (for example ?utm_source=instagram), remembered in this browser
  so it is still known when the person signs up a few pages or days later. A new utm_source replaces the old one.
*/
export function currentSource() {
  try {
    const fromLink = new URLSearchParams(window.location.search).get('utm_source')?.trim().toLowerCase();
    if (fromLink && SOURCE_RE.test(fromLink)) {
      write('localStorage', SOURCE_KEY, fromLink);
      return fromLink;
    }
  } catch {
    /* no address to read */
  }
  const saved = read('localStorage', SOURCE_KEY);
  return saved && SOURCE_RE.test(saved) ? saved : null;
}

function send(event) {
  if (refused()) return;
  const body = { events: [{ event, visitorId: visitorId(), ...(currentSource() ? { source: currentSource() } : {}) }] };
  fetch(`${apiUrl}/track`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    keepalive: true,
  }).catch(() => {});
}

// Each is sent once per browser session, so a refresh does not count twice.
function once(flag, event) {
  if (refused() || read('sessionStorage', flag)) return;
  write('sessionStorage', flag, '1');
  send(event);
}

export const trackVisit = () => once('bb_tracked_visit', 'visit');
export const trackSignupStarted = () => once('bb_tracked_signup', 'signup_started');
