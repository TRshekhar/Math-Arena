'use strict';

const { env } = require('../config/env');
const { query } = require('../db/pool');

/**
 * Housekeeping that the database functions in schema.sql expect to be scheduled.
 * Each step has its own try/catch, so one failing step never blocks the others.
 */
async function runOnce() {
  // 1. Make sure the monthly history_answers partitions exist (current month + PARTITIONS_MONTHS_AHEAD).
  try {
    await query('SELECT ensure_answers_partitions($1)', [env.PARTITIONS_MONTHS_AHEAD]);
  } catch (err) {
    console.error('[maintenance] partitions:', err.message);
  }

  // 2. Permanently delete soft-deleted questions older than SOFT_DELETE_RETENTION_DAYS
  //    (questions that were used in a contest are always kept for the history).
  try {
    const { rows } = await query(
      'SELECT purge_deleted_questions(make_interval(days => $1)) AS purged',
      [env.SOFT_DELETE_RETENTION_DAYS],
    );
    if (rows[0].purged) console.log(`[maintenance] purged ${rows[0].purged} deleted question(s)`);
  } catch (err) {
    console.error('[maintenance] purge:', err.message);
  }

  // 2b. Single-screen contests have no socket to tell us the organizer left: cancel the abandoned ones.
  try {
    const { rowCount } = await query(
      `UPDATE history SET status = 'cancelled', ended_at = now(), end_reason = 'abandoned'
        WHERE status = 'live' AND device_mode = 'single'
          AND started_at < now() - make_interval(hours => $1)`,
      [env.SINGLE_SCREEN_STALE_HOURS],
    );
    if (rowCount) console.log(`[maintenance] cancelled ${rowCount} abandoned single-screen contest(s)`);
  } catch (err) {
    console.error('[maintenance] stale single-screen:', err.message);
  }

  // 2c. Keep the analytics tables small: delete rows older than the retention settings.
  try {
    const metricsDays = env.METRICS_RETENTION_DAYS;
    const eventsDays = env.EVENTS_RETENTION_DAYS;
    const jobs = [
      ['request_metrics', 'minute', metricsDays], ['socket_metrics', 'minute', metricsDays], ['system_samples', 'sampled_at', metricsDays],
      ['app_events', 'created_at', eventsDays], ['app_errors', 'last_seen', eventsDays],
    ];
    for (const [table, col, days] of jobs) {
      const { rowCount } = await query(`DELETE FROM ${table} WHERE ${col} < now() - make_interval(days => $1)`, [days]);
      if (rowCount) console.log(`[maintenance] removed ${rowCount} old row(s) from ${table}`);
    }
  } catch (err) {
    console.error('[maintenance] analytics retention:', err.message);
  }

  // 2d. Delete uploaded pictures that no question and no contest uses any more.
  try {
    const removed = await require('../modules/images/images.service').sweepOrphans();
    if (removed) console.log(`[maintenance] removed ${removed} unused image(s)`);
  } catch (err) {
    console.error('[maintenance] images:', err.message);
  }

  // 3. Re-measure the "ideal answer time" of questions used in recently finished contests.
  try {
    const { rows } = await query(
      `SELECT DISTINCT hq.question_id
         FROM history_questions hq JOIN history h USING (contest_id)
        WHERE h.status = 'finished' AND h.ended_at > now() - make_interval(hours => $1)`,
      [env.MAINTENANCE_INTERVAL_HOURS * 2],
    );
    for (const r of rows) await query('SELECT recalc_ideal_time($1)', [r.question_id]);
  } catch (err) {
    console.error('[maintenance] ideal time:', err.message);
  }
}

/** Runs once now, then every MAINTENANCE_INTERVAL_HOURS. Returns the timer (or null when disabled). */
function startMaintenance() {
  if (!env.ENABLE_MAINTENANCE_JOBS) return null;
  runOnce();
  const timer = setInterval(runOnce, env.MAINTENANCE_INTERVAL_HOURS * 3600 * 1000);
  timer.unref(); // never keeps the process alive on its own
  return timer;
}

module.exports = { startMaintenance, runOnce };
