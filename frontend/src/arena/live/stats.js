// How fast an answer was, as a share of the time allowed. Five tags, from very fast to too slow.
export const SPEED_TAGS = [
  { key: 'very_fast', label: 'Very fast', max: 0.2 },
  { key: 'fast', label: 'Fast', max: 0.4 },
  { key: 'medium', label: 'Medium', max: 0.6 },
  { key: 'slow', label: 'Slow', max: 0.8 },
  { key: 'too_slow', label: 'Too slow', max: Infinity },
];

export const speedTag = (ratio) => SPEED_TAGS.find((tag) => ratio <= tag.max);

const clamp = (n) => Math.max(0, Math.min(1, n));

// Adds one answer to a player's running numbers.
export function addAnswer(stats, answer, limitSeconds) {
  const now = stats[answer.participantId] || {
    id: answer.participantId, name: answer.name, team: answer.team, correct: 0, wrong: 0, answered: 0, ratioSum: 0, score: 0,
  };
  const ratio = limitSeconds > 0 && answer.timeMs != null ? clamp(answer.timeMs / (limitSeconds * 1000)) : 1;
  return {
    ...stats,
    [answer.participantId]: {
      ...now,
      name: answer.name || now.name,
      team: answer.team ?? now.team,
      correct: now.correct + (answer.correct ? 1 : 0),
      wrong: now.wrong + (answer.correct ? 0 : 1),
      answered: now.answered + 1,
      ratioSum: now.ratioSum + ratio,
      score: now.score + (answer.correct ? answer.points || 0 : 0),
    },
  };
}

// Rows for the leaderboard: best score first, with the speed tag from the average.
export function leaderboardRows(stats, participants = []) {
  const rows = Object.values(stats).map((s) => ({ ...s, tag: s.answered ? speedTag(s.ratioSum / s.answered) : null }));
  participants.forEach((p) => {
    if (!stats[p.id]) rows.push({ id: p.id, name: p.name, team: p.team, correct: 0, wrong: 0, answered: 0, ratioSum: 0, score: p.score || 0, tag: null });
  });
  return rows.sort((a, b) => b.score - a.score || b.correct - a.correct || a.name.localeCompare(b.name));
}
