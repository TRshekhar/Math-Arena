'use strict';

/**
 * Single-screen contests: the whole contest is played on the organizer's one screen. The frontend picks
 * the questions from the user's inventory, shows them, runs the timer and keeps the score itself.
 *
 * The server only records what is worth keeping in history:
 *   title, created time, start time, end time, team names and the winner.
 * It stores no questions, players or answers for these contests.
 *
 *   scheduled --start--> live --end--> finished        (a live contest can also be cancelled)
 *
 * Only contests created with deviceMode "single" can be played here. They are unlimited: the daily contest
 * quota (CONTESTS_PER_DAY) applies to multi-device contests only.
 */

const { query } = require('../../db/pool');
const { AppError } = require('../../utils/AppError');
const { normalizeSettings } = require('../contests/settings');

async function requireSingle(userId, id) {
  const { rows } = await query('SELECT * FROM history WHERE contest_id = $1 AND user_id = $2', [id, userId]);
  const row = rows[0];
  if (!row) throw new AppError(404, 'Contest not found', 'NOT_FOUND');
  if (row.device_mode !== 'single') {
    throw new AppError(409, 'This contest was created for multiple devices. Create it with deviceMode "single" to play it on one screen.', 'WRONG_MODE');
  }
  return row;
}

const toApi = (row) => {
  const settings = normalizeSettings(row.contest_type, row.settings);
  return {
    id: row.contest_id,
    title: row.title,
    contestType: row.contest_type,
    deviceMode: 'single',
    status: row.status,
    teamNames: row.contest_type === 'versus' ? settings.teamNames : null,
    createdAt: row.created_at,
    startedAt: row.status === 'scheduled' ? null : row.started_at,
    endedAt: row.ended_at,
    winner: row.winner,
  };
};

/** Saves new team names in the contest settings (versus only). Returns the settings to store. */
function withTeamNames(row, teamNames) {
  if (!teamNames) return row.settings;
  if (row.contest_type !== 'versus') throw new AppError(400, 'Team names are only used in versus contests', 'VALIDATION');
  if (teamNames[0].toLowerCase() === teamNames[1].toLowerCase()) {
    throw new AppError(400, 'The two teams need different names', 'VALIDATION');
  }
  return { ...row.settings, teamNames };
}

async function getState(userId, id) {
  return toApi(await requireSingle(userId, id));
}

/** scheduled -> live. Optionally sets the team names the organizer typed in. */
async function start(userId, id, { teamNames }) {
  const row = await requireSingle(userId, id);
  if (row.status !== 'scheduled') throw new AppError(409, `A ${row.status} contest cannot be started`, 'BAD_STATE');
  const settings = withTeamNames(row, teamNames);
  const { rows } = await query(
    `UPDATE history SET status = 'live', started_at = now(), settings = $3::jsonb
      WHERE contest_id = $1 AND user_id = $2 AND status = 'scheduled' RETURNING *`,
    [id, userId, JSON.stringify(settings)],
  );
  if (!rows[0]) throw new AppError(409, 'This contest is no longer scheduled', 'BAD_STATE');
  return toApi(rows[0]);
}

/**
 * live -> finished. The frontend decides the result and sends it:
 *   versus: winner is one of the two team names, or "draw"
 *   test:   winner is the winning player's name (free text), or null
 */
async function end(userId, id, { winner, teamNames }) {
  const row = await requireSingle(userId, id);
  if (row.status !== 'live') throw new AppError(409, 'Only a live contest can be ended', 'BAD_STATE');
  const settings = withTeamNames(row, teamNames);

  if (row.contest_type === 'versus' && winner !== null) {
    const names = normalizeSettings('versus', settings).teamNames;
    if (winner !== 'draw' && !names.includes(winner)) {
      throw new AppError(400, `For a versus contest the winner must be "${names[0]}", "${names[1]}" or "draw"`, 'VALIDATION');
    }
  }
  const { rows } = await query(
    `UPDATE history SET status = 'finished', ended_at = now(), end_reason = 'completed', winner = $3, settings = $4::jsonb
      WHERE contest_id = $1 AND user_id = $2 AND status = 'live' RETURNING *`,
    [id, userId, winner, JSON.stringify(settings)],
  );
  if (!rows[0]) throw new AppError(409, 'This contest has already ended', 'BAD_STATE');
  return toApi(rows[0]);
}

/** live -> cancelled (abandoned game). */
async function cancel(userId, id) {
  const row = await requireSingle(userId, id);
  if (row.status !== 'live') throw new AppError(409, 'Only a live contest can be cancelled', 'BAD_STATE');
  const { rows } = await query(
    "UPDATE history SET status = 'cancelled', ended_at = now(), end_reason = 'ended_by_organiser' WHERE contest_id = $1 AND status = 'live' RETURNING *",
    [id],
  );
  if (!rows[0]) throw new AppError(409, 'This contest is no longer live', 'BAD_STATE');
  return toApi(rows[0]);
}

module.exports = { getState, start, end, cancel };
