'use strict';

const { query } = require('../../db/pool');

/** utm_source -> a short lowercase tag. Anything odd becomes null (shown as "direct" in reports). */
function cleanSource(value) {
  if (typeof value !== 'string') return null;
  const s = value.trim().toLowerCase();
  return /^[a-z0-9][a-z0-9_.-]{0,39}$/.test(s) ? s : null;
}

/** Saves a batch of events: [{ event, visitorId?, userId?, source? }]. */
async function recordEvents(events) {
  if (!events.length) return 0;
  await query(
    `INSERT INTO app_events (event, visitor_id, user_id, source)
     SELECT * FROM unnest($1::text[], $2::text[], $3::bigint[], $4::text[])`,
    [
      events.map((e) => e.event),
      events.map((e) => e.visitorId ?? null),
      events.map((e) => e.userId ?? null),
      events.map((e) => cleanSource(e.source) ?? 'direct'),
    ],
  );
  return events.length;
}

/** Events the server records itself (sign-up done, first contest). Never fails the request that caused them. */
function recordEventSafe(event) {
  recordEvents([event]).catch((err) => console.error('[events]', err.message));
}

module.exports = { cleanSource, recordEvents, recordEventSafe };
