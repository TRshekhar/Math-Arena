const crypto = require('node:crypto');
const { env } = require('../../config/env');
const { query, withTransaction } = require('../../db/pool');
const { recordEventSafe } = require('../track/events');
const images = require('../images/images.service');
const { AppError } = require('../../utils/AppError');
const { hashPassword } = require('../../utils/password');
const { normalizeSettings, capacityOf } = require('./settings');

// No 0/O/1/I so codes are easy to read out loud
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const makeCode = () =>
  Array.from({ length: env.JOIN_CODE_LENGTH }, () => ALPHABET[crypto.randomInt(ALPHABET.length)]).join('');

const toApi = (r, questions) => ({
  id: r.contest_id,
  title: r.title,
  contestType: r.contest_type,
  status: r.status,
  deviceMode: r.device_mode,
  numParticipants: r.num_participants,
  settings: normalizeSettings(r.contest_type, r.settings),
  joinCode: r.join_code,
  joinPath: r.join_code ? `/join/${r.join_code}` : null,
  startedAt: r.started_at,
  endedAt: r.ended_at,
  winner: r.winner,
  createdAt: r.created_at,
  ...(questions ? { questions } : {}),
});

async function requireOwned(userId, id) {
  const { rows } = await query('SELECT * FROM history WHERE contest_id = $1 AND user_id = $2', [id, userId]);
  if (!rows[0]) throw new AppError(404, 'Contest not found', 'NOT_FOUND');
  return rows[0];
}

/** Every id must be an active question of this user. */
async function assertQuestionsOwned(db, userId, ids) {
  const { rows } = await db.query(
    'SELECT question_id FROM questions WHERE user_id = $1 AND deleted_at IS NULL AND question_id = ANY($2::bigint[])',
    [userId, ids],
  );
  if (rows.length !== ids.length) {
    const found = new Set(rows.map((r) => r.question_id));
    throw new AppError(400, 'Some questions do not exist, are deleted, or are not yours', 'BAD_QUESTIONS', {
      missing: ids.filter((i) => !found.has(i)),
    });
  }
}

/**
 * Copies each question (text, options, correct answer, times) into history_questions, keeping the order given.
 * The contest then owns its copy: later edits or deletes in the user's inventory never change its history.
 */
async function insertQuestions(db, contestId, ids) {
  await db.query(
    `INSERT INTO history_questions
       (contest_id, question_id, position, default_time_seconds, ideal_time_seconds,
        question_text, question_type, difficulty, category, option_a, option_b, option_c, option_d, correct_answer)
     SELECT $1, q.question_id, t.pos::smallint, q.default_time_seconds, COALESCE(q.ideal_time_seconds, 20),
            q.question_text, q.question_type, q.difficulty, q.category,
            q.option_a, q.option_b, q.option_c, q.option_d, q.correct_answer
       FROM unnest($2::bigint[]) WITH ORDINALITY AS t(qid, pos)
       JOIN questions q ON q.question_id = t.qid`,
    [contestId, ids],
  );
  await images.snapshot(db, contestId, ids);
}

const optionImagesOf = (m = {}) => ({ A: m.A ?? null, B: m.B ?? null, C: m.C ?? null, D: m.D ?? null });

async function loadQuestions(contestId) {
  const { rows } = await query(
    `SELECT hq.position, hq.question_id, hq.question_text, hq.question_type, hq.difficulty, hq.time_limit_seconds
       FROM history_questions hq
      WHERE hq.contest_id = $1 ORDER BY hq.position`,
    [contestId],
  );
  const imgs = await images.loadForHistory(contestId);
  return rows.map((r) => ({
    position: r.position,
    questionId: r.question_id,
    questionText: r.question_text,
    questionType: r.question_type,
    difficulty: r.difficulty,
    timeLimitSeconds: r.time_limit_seconds,
    image: imgs.get(r.question_id)?.Q ?? null,
    optionImages: r.question_type === 'mcq' ? optionImagesOf(imgs.get(r.question_id)) : null,
  }));
}

/**
 * Throws 429 when the user already created CONTESTS_PER_DAY multi-device contests today.
 * Single-screen contests are unlimited: they are neither checked nor counted. Runs inside the insert transaction.
 */
async function assertDailyLimit(db, userId) {
  if (env.CONTESTS_PER_DAY === 0) return;
  // One creator at a time per user, so two simultaneous requests cannot both slip under the limit.
  await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`contest-create:${userId}`]);
  const { rows } = await db.query(
    `WITH d AS (SELECT date_trunc('day', now() AT TIME ZONE $2) AS local_start)
     SELECT (SELECT count(*) FROM history, d WHERE user_id = $1 AND device_mode = 'multi' AND created_at >= d.local_start AT TIME ZONE $2)::int AS used,
            (SELECT (local_start + interval '1 day') AT TIME ZONE $2 FROM d) AS resets_at`,
    [userId, env.CONTEST_DAY_TIMEZONE],
  );
  if (rows[0].used >= env.CONTESTS_PER_DAY) {
    throw new AppError(
      429,
      `Daily limit reached: you can create ${env.CONTESTS_PER_DAY} contest${env.CONTESTS_PER_DAY === 1 ? '' : 's'} per day. Try again after ${new Date(rows[0].resets_at).toISOString()}`,
      'DAILY_CONTEST_LIMIT',
    );
  }
}

async function insertContest({ userId, type, deviceMode, title, settings, pinHash, questionIds }) {
  const single = deviceMode === 'single'; // single-screen contests have no join code, PIN or stored questions
  for (let attempt = 0; attempt < 8; attempt++) {
    try {
      return await withTransaction(async (db) => {
        if (deviceMode === 'multi') await assertDailyLimit(db, userId);
        const { rows } = await db.query(
          `INSERT INTO history (user_id, contest_type, device_mode, num_participants, title, join_code, join_pin_hash, settings)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb) RETURNING contest_id`,
          [userId, type, deviceMode, capacityOf(type, settings), title, single ? null : makeCode(), pinHash, JSON.stringify(settings)],
        );
        if (!single) await insertQuestions(db, rows[0].contest_id, questionIds);
        return rows[0].contest_id;
      });
    } catch (err) {
      if (err.code === '23505' && err.constraint === 'uq_history_join_code') continue; // code collision, retry
      throw err;
    }
  }
  throw new AppError(500, 'Could not allocate a join code, please try again', 'CODE_ALLOC');
}

/** Records the "first contest created" funnel event when this was the user's very first contest. Best effort. */
function recordFirstContest(userId) {
  query(
    `SELECT u.signup_source, (SELECT count(*) FROM (SELECT 1 FROM history WHERE user_id = $1 LIMIT 2) x) AS n
       FROM users u WHERE u.user_id = $1`,
    [userId],
  ).then(({ rows }) => {
    if (rows[0] && Number(rows[0].n) === 1) recordEventSafe({ event: 'first_contest_created', userId, source: rows[0].signup_source });
  }).catch((err) => console.error('[events]', err.message));
}

async function createContest(userId, { title, contestType, deviceMode = 'multi', pin, questionIds, settings }) {
  const single = deviceMode === 'single'; // played on one screen: only title, times, team names and winner are kept
  if (!single) await assertQuestionsOwned({ query }, userId, questionIds);
  const id = await insertContest({
    userId,
    type: contestType,
    deviceMode,
    title,
    settings: normalizeSettings(contestType, settings),
    pinHash: single ? null : await hashPassword(pin),
    questionIds: single ? [] : questionIds,
  });
  recordFirstContest(userId); // analytics: the funnel's last step
  return getContest(userId, id);
}

async function getContest(userId, id) {
  const row = await requireOwned(userId, id);
  return toApi(row, await loadQuestions(id));
}

async function listContests(userId, { status, page, limit }) {
  const params = [userId];
  let cond = 'user_id = $1';
  if (status) {
    params.push(status);
    cond += ` AND status = $${params.length}`;
  } else {
    cond += " AND status IN ('scheduled', 'live')"; // finished/cancelled live under /api/history
  }
  params.push(limit, (page - 1) * limit);
  const { rows } = await query(
    `SELECT *, count(*) OVER() AS total FROM history WHERE ${cond}
      ORDER BY created_at DESC LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );
  const total = rows[0]?.total ?? 0;
  return { items: rows.map((r) => toApi(r)), page, limit, total, pages: Math.ceil(total / limit) };
}

/** Contest details can only be edited before the contest is opened/started. */
async function updateContest(userId, id, patch) {
  const row = await requireOwned(userId, id);
  if (row.status !== 'scheduled') throw new AppError(409, 'Only scheduled contests can be edited', 'BAD_STATE');
  if (row.device_mode === 'single' && (patch.pin || patch.questionIds)) {
    throw new AppError(400, 'Single-screen contests have no PIN and keep no questions', 'VALIDATION');
  }

  const settings = normalizeSettings(row.contest_type, { ...row.settings, ...(patch.settings ?? {}) });
  const pinHash = patch.pin ? await hashPassword(patch.pin) : null;

  await withTransaction(async (db) => {
    if (patch.questionIds) await assertQuestionsOwned(db, userId, patch.questionIds);
    await db.query(
      `UPDATE history SET title = COALESCE($3, title), settings = $4::jsonb, num_participants = $5,
              join_pin_hash = COALESCE($6, join_pin_hash)
        WHERE contest_id = $1 AND user_id = $2`,
      [id, userId, patch.title ?? null, JSON.stringify(settings), capacityOf(row.contest_type, settings), pinHash],
    );
    if (patch.questionIds) {
      await db.query('DELETE FROM history_questions WHERE contest_id = $1', [id]);
      await insertQuestions(db, id, patch.questionIds);
    }
  });
  return getContest(userId, id);
}

/** Cancels a contest that never started (keeps the row so it still shows in history). */
async function cancelContest(userId, id) {
  const row = await requireOwned(userId, id);
  if (row.status !== 'scheduled') throw new AppError(409, 'Only scheduled contests can be cancelled', 'BAD_STATE');
  await query("UPDATE history SET status = 'cancelled', ended_at = now(), end_reason = 'ended_by_organiser' WHERE contest_id = $1", [id]);
}

/** Copy of a contest (same questions and settings) with a fresh join code, for running a parallel contest. */
async function duplicateContest(userId, id, { title, pin }) {
  const row = await requireOwned(userId, id);
  const { rows } = await query('SELECT question_id FROM history_questions WHERE contest_id = $1 ORDER BY position', [id]);
  const questionIds = rows.map((r) => r.question_id);
  await assertQuestionsOwned({ query }, userId, questionIds); // some may have been deleted since

  const newId = await insertContest({
    userId,
    type: row.contest_type,
    deviceMode: row.device_mode, // a copy is played the same way (and counted the same way) as the original
    title: (title ?? `${row.title} (copy)`).slice(0, 100),
    settings: normalizeSettings(row.contest_type, row.settings),
    pinHash: row.device_mode === 'single' ? null : pin ? await hashPassword(pin) : row.join_pin_hash, // no pin given -> same pin as the original
    questionIds,
  });
  return getContest(userId, newId);
}

module.exports = { createContest, getContest, listContests, updateContest, cancelContest, duplicateContest };
