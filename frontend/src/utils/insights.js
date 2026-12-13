/*
  Insights across an organiser's finished contests. Plain statistics, no server call:
  - accuracy per contest and its trend;
  - accuracy per topic and the questions contestants struggled with most;
  - accuracy by time of day (only compared when there are enough contests);
  - rule-based suggestions built from the above.
  Input contests come from GET /api/history/:id (contest + questions[{ position, questionId, questionText, answered, correct }]).
*/

export const MIN_TOPIC_ANSWERS = 5; // answers a topic needs before it is rated
export const MIN_QUESTION_ANSWERS = 3; // answers a question needs before it counts as hard or easy
export const HARD_BELOW = 0.25; // a question this few got right is flagged in the suggestions
export const STRUGGLE_BELOW = 0.6; // and one below this is listed under "struggled with"
export const WEAK_TOPIC_BELOW = 0.5;
export const MIN_BUCKET_CONTESTS = 2;
export const TREND_POINTS = 5; // percentage points of change that count as a trend

export const BUCKETS = [
  { key: 'morning', from: 5, to: 11 },
  { key: 'afternoon', from: 12, to: 16 },
  { key: 'evening', from: 17, to: 21 },
  { key: 'night', from: 22, to: 4 },
];

export function bucketOf(date) {
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return null;
  const h = d.getHours();
  return (BUCKETS.find((b) => (b.from <= b.to ? h >= b.from && h <= b.to : h >= b.from || h <= b.to)) || BUCKETS[3]).key;
}

const pct = (c, n) => (n ? Math.round((c / n) * 100) : null);
const mean = (list) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : 0);

// contests: [{ id, name, date, kind, players, questions }], categoryOf: Map questionId -> topic name.
export function analyseHistory({ contests = [], categoryOf = new Map() }) {
  const rows = contests
    .filter(Boolean)
    .map((c) => {
      const qs = c.questions || [];
      const answered = qs.reduce((s, q) => s + (q.answered || 0), 0);
      const correct = qs.reduce((s, q) => s + (q.correct || 0), 0);
      const withAnswers = qs.filter((q) => q.answered > 0);
      const hardest = withAnswers.slice().sort((a, b) => a.correct / a.answered - b.correct / b.answered || a.position - b.position)[0];
      return { id: c.id, name: c.name, date: c.date, kind: c.kind, players: c.players, questionCount: qs.length, answered, correct, accuracy: pct(correct, answered), hardest: hardest && hardest.correct < hardest.answered ? { position: hardest.position, text: hardest.questionText, share: hardest.correct / hardest.answered } : null, bucket: bucketOf(c.date), questions: qs };
    })
    .sort((a, b) => new Date(a.date) - new Date(b.date));
  const scored = rows.filter((r) => r.accuracy !== null);

  // Trend: the later half of the contests against the earlier half.
  let trend = null;
  if (scored.length >= 4) {
    const half = Math.floor(scored.length / 2);
    const earlier = mean(scored.slice(0, half).map((r) => r.accuracy));
    const later = mean(scored.slice(-half).map((r) => r.accuracy));
    const change = Math.round(later - earlier);
    trend = { change, direction: change >= TREND_POINTS ? 'up' : change <= -TREND_POINTS ? 'down' : 'steady' };
  }

  // Topics and questions across every contest.
  const topics = new Map();
  const questions = new Map();
  rows.forEach((r) => {
    r.questions.forEach((q) => {
      if (!q.answered) return;
      const name = (categoryOf.get(q.questionId) || categoryOf.get(String(q.questionId)) || '').trim() || 'General';
      const t = topics.get(name) || { name, answered: 0, correct: 0, contests: new Set() };
      t.answered += q.answered;
      t.correct += q.correct || 0;
      t.contests.add(r.id);
      topics.set(name, t);
      const key = q.questionId ?? `${r.id}-${q.position}`;
      const e = questions.get(key) || { key, text: q.questionText, answered: 0, correct: 0, contest: r.name, contestId: r.id, position: q.position };
      e.answered += q.answered;
      e.correct += q.correct || 0;
      questions.set(key, e);
    });
  });
  const topicList = [...topics.values()]
    .map((t) => ({ name: t.name, answered: t.answered, correct: t.correct, contests: t.contests.size, accuracy: t.correct / t.answered, rated: t.answered >= MIN_TOPIC_ANSWERS }))
    .sort((a, b) => a.accuracy - b.accuracy);
  const questionList = [...questions.values()].filter((q) => q.answered >= MIN_QUESTION_ANSWERS).map((q) => ({ ...q, share: q.correct / q.answered }));
  const hardQuestions = questionList.filter((q) => q.share < STRUGGLE_BELOW).sort((a, b) => a.share - b.share).slice(0, 5);
  const easyCount = questionList.filter((q) => q.share === 1).length;

  // Time of day.
  const buckets = BUCKETS.map((b) => {
    const inBucket = scored.filter((r) => r.bucket === b.key);
    return { key: b.key, contests: inBucket.length, accuracy: inBucket.length ? Math.round(mean(inBucket.map((r) => r.accuracy))) : null };
  });
  const comparable = buckets.filter((b) => b.contests >= MIN_BUCKET_CONTESTS).sort((a, b) => b.accuracy - a.accuracy);
  const bestTime = comparable.length >= 2 && comparable[0].accuracy - comparable[1].accuracy >= 3 ? comparable[0] : null;

  // Suggestions.
  const suggestions = [];
  topicList.filter((t) => t.rated && t.accuracy < WEAK_TOPIC_BELOW).slice(0, 2).forEach((t) => suggestions.push({ key: 'weakTopic', topic: t.name, percent: Math.round(t.accuracy * 100), contests: t.contests }));
  hardQuestions.filter((q) => q.share < HARD_BELOW).slice(0, 2).forEach((q) => suggestions.push({ key: 'hardQuestion', text: q.text, percent: Math.round(q.share * 100), contest: q.contest, contestId: q.contestId }));
  if (questionList.length >= 5 && easyCount / questionList.length >= 0.5) suggestions.push({ key: 'tooEasy', count: easyCount, total: questionList.length });
  if (trend && trend.direction === 'down') suggestions.push({ key: 'trendDown', change: Math.abs(trend.change) });
  if (trend && trend.direction === 'up') suggestions.push({ key: 'trendUp', change: trend.change });
  if (bestTime) suggestions.push({ key: 'bestTime', bucket: bestTime.key, accuracy: bestTime.accuracy });

  return {
    contests: rows,
    summary: { contests: rows.length, scored: scored.length, averageAccuracy: scored.length ? Math.round(mean(scored.map((r) => r.accuracy))) : null, trend },
    topics: topicList,
    hardQuestions,
    buckets,
    bestTime,
    suggestions,
  };
}
