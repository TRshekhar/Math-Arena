/*
  Sample numbers for the admin screens when the app runs without a backend (demo mode). The shapes follow
  API.md section 10. Nothing here is real; it only lets the screens be tried out.
*/
const DAY = 86_400_000;
const ratio = (a, b) => (b > 0 ? Math.round((a / b) * 10_000) / 10_000 : null);
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

function days(from, to) {
  const end = new Date(`${to || today()}T00:00:00Z`);
  const start = from ? new Date(`${from}T00:00:00Z`) : new Date(end.getTime() - 29 * DAY);
  const out = [];
  for (let t = start.getTime(); t <= end.getTime(); t += DAY) out.push(new Date(t).toISOString().slice(0, 10));
  return out;
}
// A steady wobble, so charts look alive and the same range always gives the same picture.
const wave = (i, base, spread, seed = 0) => Math.max(0, Math.round(base + Math.sin(i * 0.9 + seed) * spread + Math.cos(i * 0.37 + seed * 2) * spread * 0.5));
const range = (from, to) => { const d = days(from, to); return { from: d[0], to: d[d.length - 1] }; };

export function growth(from, to) {
  const list = days(from, to);
  const daily = list.map((date, i) => ({ date, newUsers: wave(i, 6, 3), activeOrganisers: wave(i, 9, 4, 1), contestsCreated: wave(i, 14, 6, 2) }));
  const cohorts = [0, 1, 2, 3].map((n) => {
    const size = 30 - n * 4;
    const weeks = Array.from({ length: 9 }, (_, w) => {
      if (w > 3 - n) return null;
      const active = Math.max(0, Math.round(size * (w === 0 ? 0.55 : 0.4 / (w + 0.4))));
      return { week: w, active, rate: ratio(active, size) };
    });
    return { cohortWeek: new Date(Date.now() - (3 - n) * 7 * DAY).toISOString().slice(0, 10), size, weeks };
  });
  return {
    range: range(from, to),
    definitions: {
      activeOrganisers: 'users who created at least one contest that day',
      retention: 'share of a signup-week cohort that created a contest in the Nth week after signing up (week 0 = signup week)',
      activation: 'signed up and created a first contest within 7 days (rate counts only users who signed up at least 7 days ago)',
    },
    daily,
    activeNow: { totalUsers: 412, dau: 38, wau: 121, mau: 236 },
    retention: { weeks: 8, cohorts },
    activation: { signups: 180, matured: 150, activatedWithin7Days: 66, rate: ratio(66, 150) },
  };
}

const SOURCES = [
  { source: 'direct', visits: 820, signupStarted: 96, signedUp: 71, firstContest: 33 },
  { source: 'instagram', visits: 540, signupStarted: 84, signedUp: 58, firstContest: 29 },
  { source: 'whatsapp', visits: 310, signupStarted: 70, signedUp: 52, firstContest: 31 },
  { source: 'college-fest', visits: 120, signupStarted: 30, signedUp: 24, firstContest: 14 },
];
const withRate = (row) => ({
  ...row,
  visitToSignupStarted: ratio(row.signupStarted, row.visits),
  signupStartedToSignedUp: ratio(row.signedUp, row.signupStarted),
  signedUpToFirstContest: ratio(row.firstContest, row.signedUp),
  visitToSignedUp: ratio(row.signedUp, row.visits),
});

export function sources(from, to) {
  return { range: range(from, to), sources: SOURCES.map(withRate) };
}

export function funnel(from, to, source) {
  const rows = SOURCES.filter((row) => !source || row.source === source);
  const sum = (key) => rows.reduce((s, row) => s + row[key], 0);
  return {
    range: range(from, to),
    source: source || null,
    note: 'Visits and sign-up starts are counted per visitor id; sign-ups and first contests per user. The steps are totals for the period, not one tracked group of people.',
    steps: withRate({ visits: sum('visits'), signupStarted: sum('signupStarted'), signedUp: sum('signedUp'), firstContest: sum('firstContest') }),
  };
}

export function contestants(from, to) {
  const list = days(from, to);
  const daily = list.map((date, i) => {
    const players = wave(i, 40, 18);
    const shown = players * 8;
    return { date, players, uniqueDevices: Math.round(players * 0.8), returningDevices: Math.round(players * 0.25), answersShown: shown, answersGiven: Math.round(shown * 0.86), answerRate: 0.86 };
  });
  const players = daily.reduce((s, d) => s + d.players, 0);
  return {
    range: range(from, to),
    note: 'Join counts come from socket metrics, which are kept 30 days.',
    daily,
    totals: { players, uniqueDevices: Math.round(players * 0.7), playersWithDeviceId: Math.round(players * 0.9), returningDevices: Math.round(players * 0.18), returningShare: 0.26 },
    join: { requests: Math.round(players * 1.1), failed: Math.round(players * 0.08), failedByCode: { WRONG_PIN: Math.round(players * 0.05), NOT_FOUND: Math.round(players * 0.02), KICKED: 3 }, approved: players, rejected: 4, successRate: 0.89 },
    completion: { finished: Math.round(players * 0.78), left: Math.round(players * 0.15), kicked: 4, inProgress: 9, rate: 0.8 },
    answers: {
      shown: players * 8, given: Math.round(players * 6.9), correct: Math.round(players * 4.4), answerRate: 0.86,
      speedTags: { veryFast: 210, fast: 540, medium: 880, slow: 410, tooSlow: 120 },
      speedTagShare: { veryFast: 0.1, fast: 0.25, medium: 0.4, slow: 0.19, tooSlow: 0.06 },
    },
  };
}

export function health(from, to) {
  const list = days(from, to);
  const stats = (i, requests) => ({
    requests, errors5xx: wave(i, 2, 2, 5), errorRate: ratio(wave(i, 2, 2, 5), requests), avgMs: 70, medianMs: wave(i, 45, 10), p95Ms: wave(i, 260, 60, 3), maxMs: 1900, slowRequests: wave(i, 9, 5),
  });
  const daily = list.map((date, i) => ({ date, ...stats(i, wave(i, 4200, 900)), connections: wave(i, 130, 40), joinFailures: wave(i, 6, 3) }));
  const total = daily.reduce((s, d) => s + d.requests, 0);
  return {
    range: range(from, to),
    note: 'Request, socket and system metrics are kept 30 days. "Slow" means slower than 1 second. Median and p95 are estimated from duration buckets.',
    requests: { overall: { requests: total, errors5xx: 60, errorRate: ratio(60, total), avgMs: 72, medianMs: 47, p95Ms: 270, maxMs: 2400, slowRequests: 210 } },
    daily,
    slowestRoutes: [
      { route: '/api/history/:id', requests: 340, errors5xx: 0, errorRate: 0, avgMs: 210, medianMs: 150, p95Ms: 780, maxMs: 1900, slowRequests: 12 },
      { route: '/api/questions', requests: 1900, errors5xx: 2, errorRate: 0.001, avgMs: 120, medianMs: 90, p95Ms: 420, maxMs: 1300, slowRequests: 20 },
    ],
    sockets: { connections: 3900, joinFailures: { WRONG_PIN: 61, NOT_FOUND: 19 }, disconnectReasons: { 'transport close': 2100, 'ping timeout': 310, 'client namespace disconnect': 1400 } },
    system: list.map((date, i) => ({ date, avgRssMb: wave(i, 150, 8), maxRssMb: wave(i, 190, 12), maxHeapMb: 90, maxEventLoopP99Ms: 35, peakSockets: wave(i, 60, 25), peakContests: wave(i, 5, 2), samples: 1440 })),
    now: { uptimeSeconds: 93_784, database: 'ok', databasePingMs: 6, memory: { rssMb: 158, heapUsedMb: 84 }, openContests: 2, connectedSockets: 37, node: 'v22.0.0' },
  };
}

export function errors(from, to, kind = 'server') {
  const all = [
    { source: 'http', status: 500, code: 'INTERNAL', route: '/api/history/:id', message: 'relation "#" does not exist', count: 4, firstSeen: new Date(Date.now() - 3 * DAY).toISOString(), lastSeen: new Date(Date.now() - 3600_000).toISOString() },
    { source: 'socket', status: 500, code: 'ERROR', route: 'answer:submit', message: 'Cannot read properties of undefined', count: 2, firstSeen: new Date(Date.now() - DAY).toISOString(), lastSeen: new Date(Date.now() - 7200_000).toISOString() },
    { source: 'socket', status: 403, code: 'WRONG_PIN', route: 'player:join', message: 'Wrong PIN', count: 61, firstSeen: new Date(Date.now() - 6 * DAY).toISOString(), lastSeen: new Date(Date.now() - 900_000).toISOString() },
    { source: 'http', status: 401, code: 'TOKEN_EXPIRED', route: '/api/profile', message: 'Token expired', count: 28, firstSeen: new Date(Date.now() - 6 * DAY).toISOString(), lastSeen: new Date(Date.now() - 1800_000).toISOString() },
  ];
  const keep = kind === 'server' ? all.filter((e) => e.status >= 500) : kind === 'client' ? all.filter((e) => e.status < 500) : all;
  return { range: range(from, to), kind, errors: keep };
}

export function live() {
  return {
    serverTime: new Date().toISOString(),
    totals: { openContests: 2, runningContests: 1, players: 31, connectedPlayers: 29, connectedSockets: 37 },
    contests: [
      { contestId: 101, hostId: 7, title: 'Friday quiz', type: 'versus', status: 'live', phase: 'question', paused: false, selfPaced: false, players: 24, connectedPlayers: 23, pending: 0, host: { id: 7, name: 'Asha', email: 'asha@example.com' } },
      { contestId: 102, hostId: 9, title: 'Maths test', type: 'test', status: 'lobby', phase: 'lobby', paused: false, selfPaced: true, players: 7, connectedPlayers: 6, pending: 2, host: { id: 9, name: 'Ravi', email: 'ravi@example.com' } },
    ],
  };
}
