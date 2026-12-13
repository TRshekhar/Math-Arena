'use strict';

const { env } = require('../config/env');
const { AppError } = require('../utils/AppError');

// ip -> { count, resetAt }.  Only WRONG code / PIN attempts are counted.
const hits = new Map();

/** Client IP of a socket (honours X-Forwarded-For only when TRUST_PROXY is set). */
function clientIp(socket) {
  const forwarded = socket.handshake.headers['x-forwarded-for'];
  if (env.TRUST_PROXY > 0 && forwarded) return String(forwarded).split(',')[0].trim();
  return socket.handshake.address;
}

const joinLimiter = {
  /** Throws 429 when the IP already used up its wrong attempts inside the window. */
  assertAllowed(ip) {
    const h = hits.get(ip);
    if (h && h.resetAt > Date.now() && h.count >= env.MAX_JOIN_ATTEMPTS) {
      throw new AppError(429, 'Too many wrong attempts. Please wait a few minutes and try again.', 'RATE_LIMITED');
    }
  },
  fail(ip) {
    const now = Date.now();
    let h = hits.get(ip);
    if (!h || h.resetAt <= now) h = { count: 0, resetAt: now + env.JOIN_ATTEMPT_WINDOW_SECONDS * 1000 };
    h.count += 1;
    hits.set(ip, h);
  },
  clear(ip) {
    hits.delete(ip);
  },
};

// Drop expired entries once a minute; unref() so this timer never keeps the process alive.
setInterval(() => {
  const now = Date.now();
  for (const [ip, h] of hits) if (h.resetAt <= now) hits.delete(ip);
}, 60_000).unref();

module.exports = { joinLimiter, clientIp };
