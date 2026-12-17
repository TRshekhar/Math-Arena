const { query, contestMonth } = require('../../db/pool');
const images = require('../images/images.service');
const { AppError } = require('../../utils/AppError');
const { buildResults } = require('../results/results.service');

async function requireOwned(userId, id) {
  const { rows } = await query('SELECT * FROM history WHERE contest_id = $1 AND user_id = $2', [id, userId]);
  if (!rows[0]) throw new AppError(404, 'Contest not found', 'NOT_FOUND');
  return rows[0];
}

/** The host's past contests (everything except contests that were never opened). */
async function listHistory(userId, { status, page, limit }) {
  const params = [userId];
  let cond = 'h.user_id = $1';
  if (status) {
    params.push(status);
    cond += ` AND h.status = $${params.length}`;
  } else {
    cond += " AND h.status <> 'scheduled'";
  }
  params.push(limit, (page - 1) * limit);
  const { rows } = await query(
    `SELECT h.contest_id, h.title, h.contest_type, h.device_mode, h.status, h.num_participants, h.started_at, h.ended_at, h.winner,
            (SELECT count(*) FROM history_participants p WHERE p.contest_id = h.contest_id AND p.kicked_at IS NULL) AS participants,
            (SELECT count(*) FROM history_questions q WHERE q.contest_id = h.contest_id) AS questions,
            count(*) OVER() AS total
       FROM history h
      WHERE ${cond}
      ORDER BY h.started_at DESC
      LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );
  const total = rows[0]?.total ?? 0;
  return {
    items: rows.map((r) => ({
      id: r.contest_id,
      title: r.title,
      contestType: r.contest_type,
      deviceMode: r.device_mode,
      status: r.status,
      capacity: r.num_participants,
      participants: r.participants,
      questions: r.questions,
      winner: r.winner,
      startedAt: r.started_at,
      endedAt: r.ended_at,
    })),
    page,
    limit,
    total,
    pages: Math.ceil(total / limit),
  };
}

/** One contest: summary, final standings/awards and per-question statistics. */
async function getHistory(userId, id) {
  const row = await requireOwned(userId, id);
  const summary = {
    id: row.contest_id,
    title: row.title,
    contestType: row.contest_type,
    deviceMode: row.device_mode,
    status: row.status,
    capacity: row.num_participants,
    settings: row.settings,
    startedAt: row.started_at,
    endedAt: row.ended_at,
    winner: row.winner,
  };
  // Single-screen contests keep only the summary (title, times, team names, winner).
  if (row.device_mode === 'single') return { contest: summary, results: null, questions: [] };
  const [results, questions, imgs] = await Promise.all([
    buildResults(id),
    query(
      `SELECT hq.position, hq.question_id, hq.question_text, hq.question_type,
              hq.default_time_seconds, hq.extended_seconds, hq.extension_count, hq.time_limit_seconds,
              count(a.answer_id) FILTER (WHERE a.answered_at IS NOT NULL) AS answered,
              count(a.answer_id) FILTER (WHERE a.is_correct) AS correct,
              round(avg(a.response_time_ms) FILTER (WHERE a.is_correct)) AS avg_correct_ms
         FROM history_questions hq
         LEFT JOIN history_answers a
                ON a.contest_id = hq.contest_id AND a.question_id = hq.question_id AND a.contest_month = $2::date
        WHERE hq.contest_id = $1
        GROUP BY hq.position, hq.question_id, hq.question_text, hq.question_type,
                 hq.default_time_seconds, hq.extended_seconds, hq.extension_count, hq.time_limit_seconds
        ORDER BY hq.position`,
      [id, contestMonth(row.started_at)],
    ),
    images.loadForHistory(id),
  ]);

  return {
    contest: summary,
    results,
    questions: questions.rows.map((q) => ({
      position: q.position,
      questionId: q.question_id,
      questionText: q.question_text,
      questionType: q.question_type,
      image: imgs.get(q.question_id)?.Q ?? null,
      optionImages: q.question_type === 'mcq'
        ? Object.fromEntries(['A', 'B', 'C', 'D'].map((k) => [k, imgs.get(q.question_id)?.[k] ?? null]))
        : null,
      defaultTimeSeconds: q.default_time_seconds,
      extendedSeconds: q.extended_seconds,
      extensionCount: q.extension_count,
      timeLimitSeconds: q.time_limit_seconds,
      answered: q.answered,
      correct: q.correct,
      avgCorrectMs: q.avg_correct_ms,
    })),
  };
}

/** Raw answers of a contest, optionally for a single participant. */
async function listAnswers(userId, id, participantId) {
  const row = await requireOwned(userId, id);
  if (row.device_mode === 'single') return [];
  const params = [id, contestMonth(row.started_at)];
  let extra = '';
  if (participantId) {
    params.push(participantId);
    extra = `AND a.participant_id = $${params.length}`;
  }
  const { rows } = await query(
    `SELECT a.participant_id, p.display_name, p.team, hq.position, a.question_id, a.selected_answer,
            a.is_correct, a.response_time_ms, a.speed_tag, a.displayed_at, a.answered_at
       FROM history_answers a
       JOIN history_participants p ON p.participant_id = a.participant_id
       JOIN history_questions hq ON hq.contest_id = a.contest_id AND hq.question_id = a.question_id
      WHERE a.contest_id = $1 AND a.contest_month = $2::date ${extra}
      ORDER BY hq.position, p.display_name`,
    params,
  );
  return rows.map((r) => ({
    participantId: r.participant_id,
    name: r.display_name,
    team: r.team,
    questionPosition: r.position,
    questionId: r.question_id,
    answer: r.selected_answer,
    correct: r.is_correct,
    responseTimeMs: r.response_time_ms,
    speedTag: r.speed_tag,
    displayedAt: r.displayed_at,
    answeredAt: r.answered_at,
  }));
}

module.exports = { listHistory, getHistory, listAnswers };
