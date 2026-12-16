'use strict';

const { env } = require('../../config/env');
const { withTransaction } = require('../../db/pool');
const { AppError } = require('../../utils/AppError');

/**
 * Safe way to run report queries so a heavy chart can never slow down live contests:
 *   - at most ADMIN_MAX_CONCURRENT_QUERIES run at the same time (the rest wait in line, the pool stays free)
 *   - every query has a statement_timeout of ADMIN_QUERY_TIMEOUT_MS
 *   - answers are cached for ADMIN_CACHE_SECONDS (and equal requests that arrive together share one run)
 */
let running = 0;
const waiting = [];

function acquire() {
  if (running < env.ADMIN_MAX_CONCURRENT_QUERIES) { running += 1; return Promise.resolve(); }
  return new Promise((resolve) => waiting.push(resolve));
}
function release() {
  const next = waiting.shift();
  if (next) next(); else running -= 1;
}

async function adminQuery(sql, params = []) {
  await acquire();
  try {
    return await withTransaction(async (client) => {
      await client.query(`SET LOCAL statement_timeout = ${Math.trunc(Number(env.ADMIN_QUERY_TIMEOUT_MS))}`);
      return client.query(sql, params);
    });
  } catch (err) {
    if (err.code === '57014') {
      throw new AppError(503, 'This report took too long. Try a shorter date range.', 'REPORT_TIMEOUT');
    }
    throw err;
  } finally {
    release();
  }
}

const cache = new Map(); // key -> { until, promise }
const MAX_CACHE = 200;

/** cached(key, fn): returns { value, hit }. The same key within ADMIN_CACHE_SECONDS reuses the first result. */
async function cached(key, fn) {
  const ttl = env.ADMIN_CACHE_SECONDS * 1000;
  const now = Date.now();
  const entry = cache.get(key);
  if (ttl > 0 && entry && entry.until > now) return { value: await entry.promise, hit: true };
  const promise = fn();
  if (ttl > 0) {
    cache.set(key, { until: now + ttl, promise });
    if (cache.size > MAX_CACHE) cache.delete(cache.keys().next().value);
    promise.catch(() => cache.delete(key)); // never keep a failure
  }
  return { value: await promise, hit: false };
}

const clearCache = () => cache.clear();

module.exports = { adminQuery, cached, clearCache };
