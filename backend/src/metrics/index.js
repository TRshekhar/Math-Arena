'use strict';

/**
 * Collects request, socket, error and system metrics in memory and writes them to PostgreSQL once a minute,
 * already rolled up (one row per minute / route / status ..., never one row per request).
 *
 *   metrics.recordRequest(route, method, status, ms)
 *   metrics.recordSocket(metric, label)            connection | disconnect | join_request | join_failed | join_approved | join_rejected
 *   metrics.recordError({ source, status, code, route, message })
 *   metrics.start({ liveStats })                   starts the 60-second flush + system sample
 *   metrics.stop()                                 final flush (called on shutdown)
 */

const crypto = require('node:crypto');
const { monitorEventLoopDelay } = require('node:perf_hooks');
const { env } = require('../config/env');
const { query } = require('../db/pool');

const MAX_KEYS = 5000;                       // safety valve: never let an unexpected explosion of keys eat memory
const BOUNDS = [50, 100, 250, 500, 1000, 2500]; // request duration buckets in ms (the last bucket is "over")

let requests = new Map();                    // `${minute}|${route}|${method}|${status}` -> row
let sockets = new Map();                     // `${minute}|${metric}|${label}` -> row
let errors = new Map();                      // signature -> row
let timer = null;
let loop = null;
let liveStatsFn = () => ({ contests: [], connectedSockets: 0 });

const minuteOf = (t = Date.now()) => new Date(Math.floor(t / 60000) * 60000).toISOString();

/** Turns a concrete URL path into a pattern so the metrics stay few: /api/contests/12 -> /api/contests/:id */
function normalizePath(p) {
  return String(p || '')
    .split('/')
    .map((seg) => {
      if (/^\d+$/.test(seg)) return ':id';
      if (seg.length >= 20 && /^[A-Za-z0-9_-]+$/.test(seg)) return ':token';
      return seg;
    })
    .join('/') || '/';
}

/**
 * Name of the route a request hit, as a pattern: /api/contests/12/screen/start -> /api/contests/:id/screen/start.
 * Built from the original URL (req.baseUrl is reset by Express after an error). Unknown paths are "unmatched".
 */
function routeOf(req) {
  const url = String(req.originalUrl || req.url || '').split('?')[0];
  if (!req.route) return url.startsWith('/static') ? '/static/*' : 'unmatched';
  const segs = url.split('/');
  return segs.map((seg, i) => {
    if (/^\d+$/.test(seg)) return ':id';
    if (seg.length >= 20 && /^[A-Za-z0-9_-]+$/.test(seg)) return ':token';
    if (segs[i - 1] === 'join' || (segs[i - 1] === 'contests' && segs[i - 2] === 'public')) return ':code';
    return seg;
  }).join('/') || '/';
}

function recordRequest(route, method, status, ms) {
  if (!env.METRICS_ENABLED) return;
  const key = `${minuteOf()}|${route}|${method}|${status}`;
  let row = requests.get(key);
  if (!row) {
    if (requests.size >= MAX_KEYS) return;
    row = { minute: key.split('|')[0], route, method, status, count: 0, sum: 0, max: 0, b: [0, 0, 0, 0, 0, 0, 0] };
    requests.set(key, row);
  }
  const d = Math.max(0, Math.round(ms));
  row.count += 1;
  row.sum += d;
  if (d > row.max) row.max = d;
  let i = BOUNDS.findIndex((bound) => d <= bound);
  if (i === -1) i = BOUNDS.length;
  row.b[i] += 1;
}

function recordSocket(metric, label = '') {
  if (!env.METRICS_ENABLED) return;
  const key = `${minuteOf()}|${metric}|${label}`;
  const row = sockets.get(key);
  if (row) row.count += 1;
  else if (sockets.size < MAX_KEYS) sockets.set(key, { minute: key.split('|')[0], metric, label: String(label).slice(0, 60), count: 1 });
}

/** Errors are grouped by signature; numbers in the message are masked so "contest 12" and "contest 13" are one error. */
function recordError({ source, status, code, route, message }) {
  if (!env.METRICS_ENABLED) return;
  const msg = String(message ?? '').replace(/\d+/g, '#').slice(0, 200);
  const signature = crypto.createHash('md5').update([source, status, code, route, msg].join('|')).digest('hex');
  const now = new Date().toISOString();
  const row = errors.get(signature);
  if (row) { row.count += 1; row.lastSeen = now; return; }
  if (errors.size >= 1000) return;
  errors.set(signature, { signature, source, status, code: String(code ?? 'ERROR').slice(0, 60), route: String(route).slice(0, 120), message: msg, count: 1, firstSeen: now, lastSeen: now });
}

async function flush() {
  const reqRows = [...requests.values()];
  const sockRows = [...sockets.values()];
  const errRows = [...errors.values()];
  requests = new Map();
  sockets = new Map();
  errors = new Map();

  try {
    if (reqRows.length) {
      const col = (f) => reqRows.map(f);
      await query(
        `INSERT INTO request_metrics (minute, route, method, status, count, sum_ms, max_ms, b50, b100, b250, b500, b1000, b2500, b_over)
         SELECT * FROM unnest($1::timestamptz[], $2::text[], $3::text[], $4::smallint[], $5::int[], $6::bigint[], $7::int[],
                              $8::int[], $9::int[], $10::int[], $11::int[], $12::int[], $13::int[], $14::int[])
         ON CONFLICT (minute, route, method, status) DO UPDATE SET
           count = request_metrics.count + EXCLUDED.count, sum_ms = request_metrics.sum_ms + EXCLUDED.sum_ms,
           max_ms = GREATEST(request_metrics.max_ms, EXCLUDED.max_ms),
           b50 = request_metrics.b50 + EXCLUDED.b50, b100 = request_metrics.b100 + EXCLUDED.b100,
           b250 = request_metrics.b250 + EXCLUDED.b250, b500 = request_metrics.b500 + EXCLUDED.b500,
           b1000 = request_metrics.b1000 + EXCLUDED.b1000, b2500 = request_metrics.b2500 + EXCLUDED.b2500,
           b_over = request_metrics.b_over + EXCLUDED.b_over`,
        [col((r) => r.minute), col((r) => r.route), col((r) => r.method), col((r) => r.status), col((r) => r.count), col((r) => r.sum),
          col((r) => r.max), ...[0, 1, 2, 3, 4, 5, 6].map((i) => col((r) => r.b[i]))],
      );
    }
    if (sockRows.length) {
      await query(
        `INSERT INTO socket_metrics (minute, metric, label, count)
         SELECT * FROM unnest($1::timestamptz[], $2::text[], $3::text[], $4::int[])
         ON CONFLICT (minute, metric, label) DO UPDATE SET count = socket_metrics.count + EXCLUDED.count`,
        [sockRows.map((r) => r.minute), sockRows.map((r) => r.metric), sockRows.map((r) => r.label), sockRows.map((r) => r.count)],
      );
    }
    if (errRows.length) {
      await query(
        `INSERT INTO app_errors (day, signature, source, status, code, route, message, count, first_seen, last_seen)
         SELECT (t.last_seen AT TIME ZONE $1::text)::date, t.signature, t.source, t.status, t.code, t.route, t.message, t.count, t.first_seen, t.last_seen
           FROM unnest($2::text[], $3::text[], $4::smallint[], $5::text[], $6::text[], $7::text[], $8::int[], $9::timestamptz[], $10::timestamptz[])
                AS t(signature, source, status, code, route, message, count, first_seen, last_seen)
         ON CONFLICT (day, signature) DO UPDATE SET
           count = app_errors.count + EXCLUDED.count, first_seen = LEAST(app_errors.first_seen, EXCLUDED.first_seen),
           last_seen = GREATEST(app_errors.last_seen, EXCLUDED.last_seen)`,
        [env.REPORT_TIMEZONE, errRows.map((r) => r.signature), errRows.map((r) => r.source), errRows.map((r) => r.status),
          errRows.map((r) => r.code), errRows.map((r) => r.route), errRows.map((r) => r.message), errRows.map((r) => r.count),
          errRows.map((r) => r.firstSeen), errRows.map((r) => r.lastSeen)],
      );
    }
  } catch (err) {
    console.error('[metrics] flush failed:', err.message); // metrics are best effort, never a reason to fail a request
  }
}

async function sample() {
  try {
    const mem = process.memoryUsage();
    const live = liveStatsFn();
    const toMs = (ns) => (Number.isFinite(ns) ? Math.round((ns / 1e6) * 100) / 100 : null);
    const p50 = loop ? toMs(loop.percentile(50)) : null;
    const p99 = loop ? toMs(loop.percentile(99)) : null;
    loop?.reset();
    await query(
      `INSERT INTO system_samples (sampled_at, rss_mb, heap_used_mb, loop_p50_ms, loop_p99_ms, open_contests, connected_sockets)
       VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (sampled_at) DO NOTHING`,
      [minuteOf(), Math.round(mem.rss / 1048576), Math.round(mem.heapUsed / 1048576), p50, p99, live.contests.length, live.connectedSockets],
    );
  } catch (err) {
    console.error('[metrics] sample failed:', err.message);
  }
}

async function tick() { await flush(); await sample(); }

function start({ liveStats } = {}) {
  if (!env.METRICS_ENABLED || timer) return null;
  if (liveStats) liveStatsFn = liveStats;
  loop = monitorEventLoopDelay({ resolution: 20 });
  loop.enable();
  timer = setInterval(tick, 60_000);
  timer.unref();
  return timer;
}

async function stop() {
  if (timer) clearInterval(timer);
  timer = null;
  loop?.disable();
  await flush();
}

module.exports = { recordRequest, recordSocket, recordError, normalizePath, routeOf, flush, sample, start, stop, BOUNDS };
