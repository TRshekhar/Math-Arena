'use strict';

const metrics = require('../metrics');

/** Records route, status and duration of every API request (rolled up per minute by src/metrics). */
function requestMetrics(req, res, next) {
  const start = process.hrtime.bigint();
  res.on('finish', () => {
    const ms = Number(process.hrtime.bigint() - start) / 1e6;
    metrics.recordRequest(metrics.routeOf(req), req.method, res.statusCode, ms);
  });
  next();
}

module.exports = { requestMetrics };
