'use strict';

/**
 * Numbers for the super-admin dashboard. Every function takes { from, to } (YYYY-MM-DD, both days included),
 * buckets days in REPORT_TIMEZONE (Asia/Kolkata) and reads only indexed ranges.
 */

const { env } = require('../../config/env');
const { query } = require('../../db/pool');
const { adminQuery } = require('./admin.db');
const { BOUNDS } = require('../../metrics');

// SQL building blocks. $1 = from (date), $2 = to (date), $3 = time zone.
const LO = "(($1::date)::timestamp AT TIME ZONE $3::text)";
const HI = "((($2::date + 1))::timestamp AT TIME ZONE $3::text)";
const DAY = (col) => `((${col} AT TIME ZONE $3::text)::date)`;
const DAYS = "SELECT d::date AS day FROM generate_series($1::date, $2::date, interval '1 day') d";
const run = (sql, { from, to }, extra = []) => adminQuery(sql, [from, to, env.REPORT_TIMEZONE, ...extra]).then((r) => r.rows);

const ratio = (a, b, digits = 4) => (b > 0 ? Math.round((a / b) * 10 ** digits) / 10 ** digits : null);
const n = (v) => Number(v ?? 0);

// ======================================================================= growth
async function growth(range) {
  const [daily, now, sizes, cells, activation] = await Promise.all([
    run(`WITH days AS (${DAYS}),
      su  AS (SELECT ${DAY('created_at')} AS day, count(*) AS n FROM users WHERE created_at >= ${LO} AND created_at < ${HI} GROUP BY 1),
      org AS (SELECT ${DAY('created_at')} AS day, count(DISTINCT user_id) AS active, count(*) AS contests
                FROM history WHERE created_at >= ${LO} AND created_at < ${HI} GROUP BY 1)
      SELECT to_char(days.day, 'YYYY-MM-DD') AS date, COALESCE(su.n, 0) AS new_users,
             COALESCE(org.active, 0) AS active_organisers, COALESCE(org.contests, 0) AS contests_created
        FROM days LEFT JOIN su USING (day) LEFT JOIN org USING (day) ORDER BY days.day`, range),
    adminQuery(`SELECT count(*) AS total_users,
        count(*) FILTER (WHERE last_active_at >= now() - interval '1 day')  AS dau,
        count(*) FILTER (WHERE last_active_at >= now() - interval '7 days') AS wau,
        count(*) FILTER (WHERE last_active_at >= now() - interval '30 days') AS mau
      FROM users`).then((r) => r.rows[0]),
    run(`SELECT to_char(date_trunc('week', created_at AT TIME ZONE $3::text)::date, 'YYYY-MM-DD') AS cohort, count(*) AS size,
                ((date_trunc('week', now() AT TIME ZONE $3::text)::date - date_trunc('week', created_at AT TIME ZONE $3::text)::date) / 7) AS weeks_elapsed
           FROM users WHERE created_at >= ${LO} AND created_at < ${HI} GROUP BY 1, 3 ORDER BY 1`, range),
    run(`WITH cohort AS (SELECT user_id, date_trunc('week', created_at AT TIME ZONE $3::text)::date AS cw
                           FROM users WHERE created_at >= ${LO} AND created_at < ${HI}),
          act AS (SELECT DISTINCT h.user_id, date_trunc('week', h.created_at AT TIME ZONE $3::text)::date AS aw
                    FROM history h JOIN cohort c ON c.user_id = h.user_id WHERE h.created_at >= ${LO})
         SELECT to_char(c.cw, 'YYYY-MM-DD') AS cohort, ((a.aw - c.cw) / 7) AS week, count(DISTINCT c.user_id) AS active
           FROM cohort c JOIN act a ON a.user_id = c.user_id AND a.aw >= c.cw GROUP BY 1, 2`, range),
    run(`SELECT count(*) AS signups,
                count(*) FILTER (WHERE u.created_at <= now() - interval '7 days') AS matured,
                count(*) FILTER (WHERE fc.first_at IS NOT NULL AND fc.first_at <= u.created_at + interval '7 days') AS activated
           FROM users u
           LEFT JOIN (SELECT user_id, min(created_at) AS first_at FROM history
                       WHERE user_id IN (SELECT user_id FROM users WHERE created_at >= ${LO} AND created_at < ${HI}) GROUP BY user_id) fc
             ON fc.user_id = u.user_id
          WHERE u.created_at >= ${LO} AND u.created_at < ${HI}`, range).then((r) => r[0]),
  ]);

  // Weekly cohorts: share of each signup-week cohort that created a contest in week 0, 1, 2 ... after signing up.
  const WEEKS = 8;
  const byCell = new Map(cells.map((c) => [`${c.cohort}|${c.week}`, n(c.active)]));
  const cohorts = sizes.map((s) => {
    const size = n(s.size);
    const weeks = [];
    for (let w = 0; w <= WEEKS; w += 1) {
      if (w > n(s.weeks_elapsed)) { weeks.push(null); continue; } // that week has not happened yet
      const active = byCell.get(`${s.cohort}|${w}`) ?? 0;
      weeks.push({ week: w, active, rate: ratio(active, size) });
    }
    return { cohortWeek: s.cohort, size, weeks };
  });

  const signups = n(activation.signups);
  const matured = n(activation.matured);
  return {
    range,
    definitions: {
      activeOrganisers: 'users who created at least one contest that day',
      retention: 'share of a signup-week cohort that created a contest in the Nth week after signing up (week 0 = signup week)',
      activation: 'signed up and created a first contest within 7 days (rate counts only users who signed up at least 7 days ago)',
    },
    daily: daily.map((d) => ({ date: d.date, newUsers: n(d.new_users), activeOrganisers: n(d.active_organisers), contestsCreated: n(d.contests_created) })),
    activeNow: { totalUsers: n(now.total_users), dau: n(now.dau), wau: n(now.wau), mau: n(now.mau) },
    retention: { weeks: WEEKS, cohorts },
    activation: { signups, matured, activatedWithin7Days: n(activation.activated), rate: ratio(n(activation.activated), matured) },
  };
}

// ======================================================================= funnel and sources
const withRate = (row) => ({
  ...row,
  visitToSignupStarted: ratio(row.signupStarted, row.visits),
  signupStartedToSignedUp: ratio(row.signedUp, row.signupStarted),
  signedUpToFirstContest: ratio(row.firstContest, row.signedUp),
  visitToSignedUp: ratio(row.signedUp, row.visits),
});

async function funnel(range, { source = null } = {}) {
  const [ev, us] = await Promise.all([
    run(`SELECT count(DISTINCT visitor_id) FILTER (WHERE event = 'visit') AS visits,
                count(DISTINCT visitor_id) FILTER (WHERE event = 'signup_started') AS started
           FROM app_events WHERE created_at >= ${LO} AND created_at < ${HI} AND ($4::text IS NULL OR source = $4)`, range, [source]).then((r) => r[0]),
    run(`SELECT count(*) AS signed_up,
                count(*) FILTER (WHERE EXISTS (SELECT 1 FROM history h WHERE h.user_id = u.user_id)) AS first_contest
           FROM users u WHERE u.created_at >= ${LO} AND u.created_at < ${HI}
            AND ($4::text IS NULL OR COALESCE(u.signup_source, 'direct') = $4)`, range, [source]).then((r) => r[0]),
  ]);
  return {
    range, source,
    note: 'Visits and sign-up starts are counted per visitor id; sign-ups and first contests per user. The steps are totals for the period, not one tracked group of people.',
    steps: withRate({ visits: n(ev.visits), signupStarted: n(ev.started), signedUp: n(us.signed_up), firstContest: n(us.first_contest) }),
  };
}

async function sources(range) {
  const rows = await run(
    `WITH v AS (SELECT source, count(DISTINCT visitor_id) FILTER (WHERE event = 'visit') AS visits,
                       count(DISTINCT visitor_id) FILTER (WHERE event = 'signup_started') AS started
                  FROM app_events WHERE created_at >= ${LO} AND created_at < ${HI} GROUP BY source),
          s AS (SELECT COALESCE(signup_source, 'direct') AS source, count(*) AS signed_up,
                       count(*) FILTER (WHERE EXISTS (SELECT 1 FROM history h WHERE h.user_id = u.user_id)) AS first_contest
                  FROM users u WHERE created_at >= ${LO} AND created_at < ${HI} GROUP BY 1)
     SELECT COALESCE(v.source, s.source) AS source, COALESCE(v.visits, 0) AS visits, COALESCE(v.started, 0) AS started,
            COALESCE(s.signed_up, 0) AS signed_up, COALESCE(s.first_contest, 0) AS first_contest
       FROM v FULL JOIN s ON s.source = v.source
      ORDER BY visits DESC, signed_up DESC LIMIT 50`, range);
  return {
    range,
    sources: rows.map((r) => withRate({
      source: r.source, visits: n(r.visits), signupStarted: n(r.started), signedUp: n(r.signed_up), firstContest: n(r.first_contest),
    })),
  };
}

// ======================================================================= contestants
async function contestants(range) {
  const [daily, totals, returning, joins, answers] = await Promise.all([
    run(`WITH days AS (${DAYS}),
          p AS (SELECT participant_id, device_id, ${DAY('joined_at')} AS day FROM history_participants
                 WHERE joined_at >= ${LO} AND joined_at < ${HI}),
          fs AS (SELECT device_id, min(joined_at) AS first_at FROM history_participants
                  WHERE device_id IN (SELECT DISTINCT device_id FROM p WHERE device_id IS NOT NULL) GROUP BY device_id)
         SELECT to_char(days.day, 'YYYY-MM-DD') AS date, count(p.participant_id) AS players, count(DISTINCT p.device_id) AS devices,
                count(DISTINCT p.device_id) FILTER (WHERE fs.first_at < (days.day::timestamp AT TIME ZONE $3::text)) AS returning_devices
           FROM days LEFT JOIN p ON p.day = days.day LEFT JOIN fs ON fs.device_id = p.device_id
          GROUP BY days.day ORDER BY days.day`, range),
    run(`SELECT count(*) AS players, count(DISTINCT device_id) AS devices, count(device_id) AS with_device,
                count(*) FILTER (WHERE status = 'finished') AS finished, count(*) FILTER (WHERE status = 'left') AS "left",
                count(*) FILTER (WHERE status = 'kicked') AS kicked, count(*) FILTER (WHERE status = 'joined') AS in_progress
           FROM history_participants WHERE joined_at >= ${LO} AND joined_at < ${HI}`, range).then((r) => r[0]),
    run(`SELECT count(DISTINCT p.device_id) AS returning_devices FROM history_participants p
          WHERE p.joined_at >= ${LO} AND p.joined_at < ${HI} AND p.device_id IS NOT NULL
            AND EXISTS (SELECT 1 FROM history_participants o WHERE o.device_id = p.device_id AND o.joined_at < ${LO})`, range).then((r) => r[0]),
    run(`SELECT metric, label, sum(count) AS total FROM socket_metrics
          WHERE minute >= ${LO} AND minute < ${HI} AND metric IN ('join_request', 'join_failed', 'join_approved', 'join_rejected')
          GROUP BY 1, 2`, range),
    run(`SELECT ${DAY('displayed_at')} AS day, count(*) AS displayed, count(answered_at) AS answered,
                count(*) FILTER (WHERE is_correct) AS correct,
                count(*) FILTER (WHERE speed_tag = 'very_fast') AS very_fast, count(*) FILTER (WHERE speed_tag = 'fast') AS fast,
                count(*) FILTER (WHERE speed_tag = 'medium') AS medium, count(*) FILTER (WHERE speed_tag = 'slow') AS slow,
                count(*) FILTER (WHERE speed_tag = 'too_slow') AS too_slow
           FROM history_answers
          WHERE contest_month >= (date_trunc('month', ${LO} AT TIME ZONE 'UTC') - interval '1 month')::date
            AND contest_month <= date_trunc('month', ${HI} AT TIME ZONE 'UTC')::date
            AND displayed_at >= ${LO} AND displayed_at < ${HI}
          GROUP BY 1`, range),
  ]);

  const answerByDay = new Map(answers.map((a) => [String(a.day instanceof Date ? a.day.toISOString().slice(0, 10) : a.day), a]));
  const sum = (key) => answers.reduce((s, a) => s + n(a[key]), 0);
  const metric = (m) => joins.filter((j) => j.metric === m).reduce((s, j) => s + n(j.total), 0);
  const failedBy = Object.fromEntries(joins.filter((j) => j.metric === 'join_failed').map((j) => [j.label || 'UNKNOWN', n(j.total)]));
  const requests = metric('join_request');
  const failed = metric('join_failed');
  const approved = metric('join_approved');
  const finished = n(totals.finished);
  const ended = finished + n(totals.left) + n(totals.kicked);
  const displayed = sum('displayed');
  const answered = sum('answered');
  const tags = { veryFast: sum('very_fast'), fast: sum('fast'), medium: sum('medium'), slow: sum('slow'), tooSlow: sum('too_slow') };
  const tagged = Object.values(tags).reduce((s, v) => s + v, 0);

  return {
    range,
    note: `Join counts come from socket metrics, which are kept ${env.METRICS_RETENTION_DAYS} days.`,
    daily: daily.map((d) => {
      const a = answerByDay.get(d.date);
      return {
        date: d.date, players: n(d.players), uniqueDevices: n(d.devices), returningDevices: n(d.returning_devices),
        answersShown: n(a?.displayed), answersGiven: n(a?.answered), answerRate: ratio(n(a?.answered), n(a?.displayed)),
      };
    }),
    totals: {
      players: n(totals.players), uniqueDevices: n(totals.devices), playersWithDeviceId: n(totals.with_device),
      returningDevices: n(returning.returning_devices),
      returningShare: ratio(n(returning.returning_devices), n(totals.devices)),
    },
    join: {
      requests, failed, failedByCode: failedBy, approved, rejected: metric('join_rejected'),
      successRate: ratio(approved, requests + failed),
    },
    completion: {
      finished, left: n(totals.left), kicked: n(totals.kicked), inProgress: n(totals.in_progress),
      rate: ratio(finished, ended), // finished / (finished + left + kicked)
    },
    answers: {
      shown: displayed, given: answered, correct: sum('correct'), answerRate: ratio(answered, displayed),
      speedTags: tags,
      speedTagShare: Object.fromEntries(Object.entries(tags).map(([k, v]) => [k, ratio(v, tagged)])),
    },
  };
}

// ======================================================================= health
/** Median / p95 from the duration buckets (linear inside the bucket). */
function percentile(buckets, maxMs, q) {
  const total = buckets.reduce((s, v) => s + v, 0);
  if (!total) return null;
  const target = q * total;
  let seen = 0;
  const lows = [0, ...BOUNDS];
  const highs = [...BOUNDS, Math.max(maxMs, BOUNDS[BOUNDS.length - 1] + 1)];
  for (let i = 0; i < buckets.length; i += 1) {
    if (seen + buckets[i] >= target && buckets[i] > 0) {
      return Math.round(lows[i] + ((target - seen) / buckets[i]) * (highs[i] - lows[i]));
    }
    seen += buckets[i];
  }
  return maxMs;
}
const bucketsOf = (r) => [r.b50, r.b100, r.b250, r.b500, r.b1000, r.b2500, r.b_over].map(n);
const BUCKET_COLS = 'sum(b50) AS b50, sum(b100) AS b100, sum(b250) AS b250, sum(b500) AS b500, sum(b1000) AS b1000, sum(b2500) AS b2500, sum(b_over) AS b_over';

function requestStats(r) {
  const b = bucketsOf(r);
  const requests = n(r.requests);
  return {
    requests, errors5xx: n(r.errors), errorRate: ratio(n(r.errors), requests),
    avgMs: requests ? Math.round(n(r.sum_ms) / requests) : null,
    medianMs: percentile(b, n(r.max_ms), 0.5), p95Ms: percentile(b, n(r.max_ms), 0.95), maxMs: n(r.max_ms),
    slowRequests: b[5] + b[6], // slower than 1 second
  };
}

async function health(range) {
  const [days, routes, sockets, system] = await Promise.all([
    run(`SELECT ${DAY('minute')} AS day, sum(count) AS requests, sum(count) FILTER (WHERE status >= 500) AS errors,
                sum(sum_ms) AS sum_ms, max(max_ms) AS max_ms, ${BUCKET_COLS}
           FROM request_metrics WHERE minute >= ${LO} AND minute < ${HI} GROUP BY 1 ORDER BY 1`, range),
    run(`SELECT route, sum(count) AS requests, sum(count) FILTER (WHERE status >= 500) AS errors,
                sum(sum_ms) AS sum_ms, max(max_ms) AS max_ms, ${BUCKET_COLS}
           FROM request_metrics WHERE minute >= ${LO} AND minute < ${HI} GROUP BY route HAVING sum(count) >= 5`, range),
    run(`SELECT ${DAY('minute')} AS day, metric, label, sum(count) AS total FROM socket_metrics
          WHERE minute >= ${LO} AND minute < ${HI} GROUP BY 1, 2, 3`, range),
    run(`SELECT ${DAY('sampled_at')} AS day, round(avg(rss_mb)) AS avg_rss_mb, max(rss_mb) AS max_rss_mb, max(heap_used_mb) AS max_heap_mb,
                max(loop_p99_ms) AS max_loop_p99_ms, max(connected_sockets) AS peak_sockets, max(open_contests) AS peak_contests, count(*) AS samples
           FROM system_samples WHERE sampled_at >= ${LO} AND sampled_at < ${HI} GROUP BY 1 ORDER BY 1`, range),
  ]);

  const dayKey = (d) => (d instanceof Date ? d.toISOString().slice(0, 10) : String(d));
  const overallAcc = { requests: 0, errors: 0, sum_ms: 0, max_ms: 0, b50: 0, b100: 0, b250: 0, b500: 0, b1000: 0, b2500: 0, b_over: 0 };
  for (const d of days) {
    for (const k of Object.keys(overallAcc)) overallAcc[k] = k === 'max_ms' ? Math.max(overallAcc[k], n(d[k])) : overallAcc[k] + n(d[k]);
  }
  const dayMap = new Map();
  const sockDay = (day) => {
    const k = dayKey(day);
    if (!dayMap.has(k)) dayMap.set(k, { connections: 0, joinFailures: 0 });
    return dayMap.get(k);
  };
  const disconnectReasons = {};
  const joinFailures = {};
  let connections = 0;
  for (const s of sockets) {
    const t = n(s.total);
    if (s.metric === 'connection') { connections += t; sockDay(s.day).connections += t; }
    if (s.metric === 'join_failed') { joinFailures[s.label || 'UNKNOWN'] = (joinFailures[s.label || 'UNKNOWN'] ?? 0) + t; sockDay(s.day).joinFailures += t; }
    if (s.metric === 'disconnect') disconnectReasons[s.label || 'unknown'] = (disconnectReasons[s.label || 'unknown'] ?? 0) + t;
  }

  return {
    range,
    note: `Request, socket and system metrics are kept ${env.METRICS_RETENTION_DAYS} days. "Slow" means slower than 1 second. Median and p95 are estimated from duration buckets.`,
    requests: { overall: requestStats(overallAcc) },
    daily: days.map((d) => ({ date: dayKey(d.day), ...requestStats(d), ...(dayMap.get(dayKey(d.day)) ?? { connections: 0, joinFailures: 0 }) })),
    slowestRoutes: routes
      .map((r) => ({ route: r.route, ...requestStats(r) }))
      .sort((a, b) => (b.p95Ms ?? 0) - (a.p95Ms ?? 0)).slice(0, 10),
    sockets: { connections, joinFailures, disconnectReasons },
    system: system.map((s) => ({
      date: dayKey(s.day), avgRssMb: n(s.avg_rss_mb), maxRssMb: n(s.max_rss_mb), maxHeapMb: n(s.max_heap_mb),
      maxEventLoopP99Ms: s.max_loop_p99_ms === null ? null : n(s.max_loop_p99_ms),
      peakSockets: n(s.peak_sockets), peakContests: n(s.peak_contests), samples: n(s.samples),
    })),
  };
}

/** The always-fresh part of /admin/health (never cached). */
async function healthNow(liveStats) {
  const t0 = process.hrtime.bigint();
  let db = 'ok';
  try { await query('SELECT 1'); } catch { db = 'unreachable'; }
  const mem = process.memoryUsage();
  const live = liveStats();
  return {
    uptimeSeconds: Math.round(process.uptime()),
    database: db, databasePingMs: Math.round(Number(process.hrtime.bigint() - t0) / 1e6),
    memory: { rssMb: Math.round(mem.rss / 1048576), heapUsedMb: Math.round(mem.heapUsed / 1048576) },
    openContests: live.contests.length, connectedSockets: live.connectedSockets,
    node: process.version,
  };
}

// ======================================================================= errors
async function errors(range, { kind = 'server', limit = 25 } = {}) {
  // server = HTTP 5xx and unexpected socket errors; client = 4xx style errors (wrong PIN, validation ...)
  const cond = kind === 'server' ? 'status >= 500' : kind === 'client' ? 'status < 500' : 'TRUE';
  const rows = await adminQuery(
    `SELECT signature, max(source) AS source, max(status) AS status, max(code) AS code, max(route) AS route, max(message) AS message,
            sum(count) AS count, min(first_seen) AS first_seen, max(last_seen) AS last_seen
       FROM app_errors WHERE day >= $1::date AND day <= $2::date AND ${cond}
      GROUP BY signature ORDER BY sum(count) DESC, max(last_seen) DESC LIMIT ${Math.trunc(limit)}`, [range.from, range.to]).then((r) => r.rows);
  return {
    range, kind,
    errors: rows.map((r) => ({
      source: r.source, status: n(r.status), code: r.code, route: r.route, message: r.message,
      count: n(r.count), firstSeen: r.first_seen, lastSeen: r.last_seen,
    })),
  };
}

// ======================================================================= live
async function live(liveStats) {
  const { contests, connectedSockets } = liveStats();
  let hosts = new Map();
  if (contests.length) {
    const { rows } = await query('SELECT user_id, name, email FROM users WHERE user_id = ANY($1::bigint[])', [[...new Set(contests.map((c) => c.hostId))]]);
    hosts = new Map(rows.map((r) => [r.user_id, r]));
  }
  return {
    serverTime: new Date().toISOString(),
    totals: {
      openContests: contests.length,
      runningContests: contests.filter((c) => c.status === 'live').length,
      players: contests.reduce((s, c) => s + c.players, 0),
      connectedPlayers: contests.reduce((s, c) => s + c.connectedPlayers, 0),
      connectedSockets,
    },
    contests: contests.map((c) => ({ ...c, host: hosts.has(c.hostId) ? { id: c.hostId, name: hosts.get(c.hostId).name, email: hosts.get(c.hostId).email } : { id: c.hostId } })),
  };
}

module.exports = { growth, funnel, sources, contestants, health, healthNow, errors, live, percentile };
