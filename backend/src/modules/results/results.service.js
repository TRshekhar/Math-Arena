const { query, contestMonth } = require('../../db/pool');
const { normalizeSettings } = require('../contests/settings');

const BIG = 1e12; // "no time recorded" sorts last
const byRank = (a, b) =>
  b.score - a.score ||
  b.correct - a.correct ||
  (a.avgMs ?? BIG) - (b.avgMs ?? BIG) ||
  a.name.localeCompare(b.name);
const pick = (arr, cmp) => (arr.length ? [...arr].sort(cmp)[0] : null);
const secs = (ms) => (ms / 1000).toFixed(2);

/**
 * Everything the final results page needs, computed from the database so it
 * keeps working after the live contest has been removed from memory.
 */
async function buildResults(contestId) {
  const { rows } = await query(
    `SELECT contest_id, title, contest_type, status, settings, started_at, ended_at
       FROM history WHERE contest_id = $1`,
    [contestId],
  );
  const c = rows[0];
  if (!c) return null;
  const settings = normalizeSettings(c.contest_type, c.settings);

  const [parts, qs, ans] = await Promise.all([
    query(
      `SELECT participant_id, display_name, team, score FROM history_participants
        WHERE contest_id = $1 AND kicked_at IS NULL`,
      [contestId],
    ),
    query('SELECT question_id, position FROM history_questions WHERE contest_id = $1', [contestId]),
    query(
      `SELECT participant_id, question_id, is_correct, response_time_ms, answered_at
         FROM history_answers WHERE contest_id = $1 AND contest_month = $2::date`,
      [contestId, contestMonth(c.started_at)],
    ),
  ]);

  const position = new Map(qs.rows.map((q) => [q.question_id, q.position]));
  const stats = new Map(
    parts.rows.map((p) => [
      p.participant_id,
      { id: p.participant_id, name: p.display_name, team: p.team, score: p.score, correct: 0, answered: 0,
        sumMs: 0, timed: 0, bestMs: null, bestPos: null, streak: 0, bestStreak: 0 },
    ]),
  );

  const answers = [...ans.rows].sort((a, b) => position.get(a.question_id) - position.get(b.question_id));
  for (const r of answers) {
    const s = stats.get(r.participant_id);
    if (!s) continue; // kicked players are left out
    if (r.answered_at) s.answered += 1;
    if (r.is_correct) {
      s.correct += 1;
      s.streak += 1;
      s.bestStreak = Math.max(s.bestStreak, s.streak);
      if (r.response_time_ms != null) {
        s.sumMs += r.response_time_ms;
        s.timed += 1;
        if (s.bestMs === null || r.response_time_ms < s.bestMs) {
          s.bestMs = r.response_time_ms;
          s.bestPos = position.get(r.question_id);
        }
      }
    } else {
      s.streak = 0;
    }
  }
  const asked = new Set(ans.rows.map((r) => r.question_id)).size;

  const list = [...stats.values()];
  for (const s of list) {
    s.avgMs = s.timed ? Math.round(s.sumMs / s.timed) : null;
    s.accuracy = s.answered ? s.correct / s.answered : null;
  }
  list.sort(byRank);
  const standings = list.map((s, i) => ({
    rank: i + 1,
    participantId: s.id,
    name: s.name,
    team: s.team,
    score: s.score,
    correct: s.correct,
    answered: s.answered,
    accuracy: s.accuracy === null ? null : Math.round(s.accuracy * 100),
    avgMs: s.avgMs,
  }));

  // ---- winner / loser --------------------------------------------------------
  let winner = null;
  let loser = null;
  let teams = null;
  if (c.contest_type === 'versus') {
    teams = [1, 2].map((t) => {
      const members = list.filter((s) => s.team === t);
      return {
        team: t,
        name: settings.teamNames[t - 1],
        score: members.reduce((n, s) => n + s.score, 0),
        correct: members.reduce((n, s) => n + s.correct, 0),
        players: members.length,
      };
    });
    if (list.length) {
      if (teams[0].score === teams[1].score) {
        winner = { type: 'draw' };
      } else {
        const [w, l] = teams[0].score > teams[1].score ? [teams[0], teams[1]] : [teams[1], teams[0]];
        winner = { type: 'team', ...w };
        loser = { type: 'team', ...l };
      }
    }
  } else if (standings.length) {
    winner = { type: 'player', ...standings[0] };
    if (standings.length > 1) loser = { type: 'player', ...standings[standings.length - 1] };
  }

  // ---- awards ---------------------------------------------------------------
  const awards = [];
  const add = (key, title, emoji, s, detail) => {
    if (s) awards.push({ key, title, emoji, participantId: s.id, name: s.name, team: s.team, detail: detail(s) });
  };
  const timed = list.filter((s) => s.bestMs !== null);
  const enoughAnswered = Math.max(1, Math.ceil(asked / 2));

  add('brilliant', 'Brilliant', '🧠',
    pick(list.filter((s) => s.correct > 0),
      (a, b) => b.correct - a.correct || (b.accuracy ?? 0) - (a.accuracy ?? 0) || (a.avgMs ?? BIG) - (b.avgMs ?? BIG)),
    (s) => `${s.correct} correct answer${s.correct === 1 ? '' : 's'}`);

  add('lightning', 'Lightning answer', '⚡', pick(timed, (a, b) => a.bestMs - b.bestMs),
    (s) => `${secs(s.bestMs)}s on question ${s.bestPos}`);

  add('speedster', 'Fastest', '🚀', pick(timed, (a, b) => a.avgMs - b.avgMs),
    (s) => `${secs(s.avgMs)}s average per correct answer`);

  add('sharpshooter', 'Sharpshooter', '🎯',
    pick(list.filter((s) => s.answered >= enoughAnswered && s.correct > 0),
      (a, b) => b.accuracy - a.accuracy || b.correct - a.correct),
    (s) => `${Math.round(s.accuracy * 100)}% accuracy`);

  add('unstoppable', 'Unstoppable', '🔥', pick(list.filter((s) => s.bestStreak >= 2), (a, b) => b.bestStreak - a.bestStreak),
    (s) => `${s.bestStreak} correct in a row`);

  return {
    contest: {
      id: c.contest_id,
      title: c.title,
      type: c.contest_type,
      status: c.status,
      startedAt: c.started_at,
      endedAt: c.ended_at,
      totalQuestions: qs.rows.length,
      askedQuestions: asked,
    },
    winner,
    loser,
    teams,
    standings,
    awards,
  };
}

module.exports = { buildResults };
