/*
  Performance analysis of a finished test contest. Plain statistics, no server call:
  - topic mastery: each contestant's accuracy per category, pulled towards their own overall accuracy when they
    answered few questions in a topic (shrinkage with a prior worth PRIOR questions), so 1 of 1 does not look like mastery;
  - strong / average / weak per topic, only when there are at least MIN_QUESTIONS answers in the topic;
  - difficulty profile (easy, medium, hard) and speed (time used compared with the time allowed);
  - rule-based insights (rushed answers, careless misses on easy questions, skipped questions);
  - every wrong answer with the correct answer.
*/

export const STRONG_AT = 0.7;
export const WEAK_BELOW = 0.5;
export const MIN_QUESTIONS = 2;
const PRIOR = 2;
const DIFFICULTIES = ['easy', 'medium', 'hard'];

export const levelOf = (n, mastery) => (n < MIN_QUESTIONS ? 'unknown' : mastery >= STRONG_AT ? 'strong' : mastery < WEAK_BELOW ? 'weak' : 'average');
export const confidenceOf = (n) => (n >= 4 ? 'high' : n >= 3 ? 'medium' : 'low');

const blank = (value) => value === undefined || value === null || String(value).trim() === '';

// "B. Option text" for a multiple-choice answer, the text itself otherwise.
export function answerText(answer, detail) {
  if (blank(answer)) return '';
  const key = String(answer).trim();
  const options = detail?.options;
  if (options && !Array.isArray(options) && options[key.toUpperCase()] !== undefined) return `${key.toUpperCase()}. ${options[key.toUpperCase()]}`;
  return key;
}

// questions: GET /api/history/:id `questions`; details: Map questionId -> question from the bank (may be missing);
// answers: rows of GET /api/history/:id/answers { participantId, name, position, questionId, answer, correct, ms }.
export function analyseTest({ questions = [], details = new Map(), answers = [] }) {
  const meta = questions.map((q) => {
    const d = details.get(q.questionId) || details.get(String(q.questionId)) || null;
    return {
      position: q.position,
      id: q.questionId,
      text: q.questionText || d?.questionText || '',
      category: (d?.category || '').trim() || 'General',
      difficulty: DIFFICULTIES.includes(d?.difficulty) ? d.difficulty : 'medium',
      limitMs: (q.timeLimitSeconds || q.defaultTimeSeconds || 0) * 1000,
      correctAnswer: d ? answerText(d.correctAnswer, d) : '',
      known: Boolean(d),
      answered: q.answered ?? 0,
      correct: q.correct ?? 0,
    };
  });
  const byPosition = new Map(meta.map((m) => [m.position, m]));

  const people = new Map();
  answers.forEach((row) => {
    const id = row.participantId ?? row.name;
    if (!people.has(id)) people.set(id, { id, name: row.name, rows: [] });
    people.get(id).rows.push(row);
  });

  const total = meta.length;
  const report = [...people.values()].map((person) => {
    const given = person.rows.filter((r) => !blank(r.answer));
    const correct = given.filter((r) => r.correct).length;
    const overall = given.length ? correct / given.length : 0.5;

    const topics = new Map();
    const levels = { easy: { n: 0, c: 0 }, medium: { n: 0, c: 0 }, hard: { n: 0, c: 0 } };
    const wrongAnswers = [];
    let ratioSum = 0;
    let ratioCount = 0;
    let rushed = 0;
    let tookLong = 0;
    let easyMisses = 0;

    given.forEach((r) => {
      const q = byPosition.get(r.position);
      if (!q) return;
      const topic = topics.get(q.category) || { name: q.category, n: 0, c: 0 };
      topic.n += 1;
      if (r.correct) topic.c += 1;
      topics.set(q.category, topic);
      levels[q.difficulty].n += 1;
      if (r.correct) levels[q.difficulty].c += 1;
      const ratio = q.limitMs > 0 && r.ms != null ? Math.min(2, r.ms / q.limitMs) : null;
      if (ratio !== null) { ratioSum += ratio; ratioCount += 1; }
      if (!r.correct) {
        if (ratio !== null && ratio < 0.3) rushed += 1;
        if (ratio !== null && ratio > 0.8) tookLong += 1;
        if (q.difficulty === 'easy') easyMisses += 1;
        wrongAnswers.push({ position: q.position, text: q.text, category: q.category, difficulty: q.difficulty, given: answerText(r.answer, details.get(q.id)), correct: q.correctAnswer, known: q.known, ms: r.ms });
      }
    });
    // Questions left blank are wrong too: show them with the correct answer.
    const answeredPositions = new Set(given.map((r) => r.position));
    meta.forEach((q) => {
      if (answeredPositions.has(q.position)) return;
      wrongAnswers.push({ position: q.position, text: q.text, category: q.category, difficulty: q.difficulty, given: '', correct: q.correctAnswer, known: q.known, ms: null });
    });
    wrongAnswers.sort((a, b) => a.position - b.position);

    const categories = [...topics.values()]
      .map((t) => {
        const mastery = (t.c + PRIOR * overall) / (t.n + PRIOR);
        return { name: t.name, n: t.n, c: t.c, accuracy: t.n ? t.c / t.n : 0, mastery, level: levelOf(t.n, mastery), confidence: confidenceOf(t.n) };
      })
      .sort((a, b) => b.mastery - a.mastery);
    const strong = categories.filter((t) => t.level === 'strong');
    const weak = categories.filter((t) => t.level === 'weak').sort((a, b) => b.n * (1 - b.mastery) - a.n * (1 - a.mastery));

    const avgRatio = ratioCount ? ratioSum / ratioCount : null;
    const insights = [];
    if (strong[0]) insights.push({ key: 'strongest', topic: strong[0].name, c: strong[0].c, n: strong[0].n });
    if (weak[0]) insights.push({ key: 'focus', topic: weak[0].name, c: weak[0].c, n: weak[0].n });
    const wrongGiven = given.length - correct;
    if (rushed >= 2 && rushed * 2 >= wrongGiven) insights.push({ key: 'rushed', count: rushed, total: wrongGiven });
    if (tookLong >= 2 && tookLong * 2 >= wrongGiven) insights.push({ key: 'tookLong', count: tookLong, total: wrongGiven });
    if (easyMisses >= 1) insights.push({ key: 'easyMisses', count: easyMisses });
    if (total - given.length > 0) insights.push({ key: 'skipped', count: total - given.length });
    if (given.length && correct === given.length && given.length === total) insights.push({ key: 'perfect' });

    return {
      id: person.id,
      name: person.name,
      attempted: given.length,
      unanswered: Math.max(0, total - given.length),
      correct,
      wrong: wrongGiven,
      accuracy: given.length ? Math.round((correct / given.length) * 100) : 0,
      categories,
      strong,
      weak,
      levels,
      speed: avgRatio === null ? null : { ratio: avgRatio, label: avgRatio < 0.4 ? 'fast' : avgRatio > 0.75 ? 'slow' : 'steady' },
      wrongAnswers,
      insights,
    };
  });
  report.sort((a, b) => b.correct - a.correct || b.accuracy - a.accuracy || a.name.localeCompare(b.name));

  // The whole group: accuracy per topic and the questions most people missed.
  const groupTopics = new Map();
  meta.forEach((q) => {
    const t = groupTopics.get(q.category) || { name: q.category, n: 0, c: 0, questions: 0 };
    t.n += q.answered;
    t.c += q.correct;
    t.questions += 1;
    groupTopics.set(q.category, t);
  });
  const topics = [...groupTopics.values()]
    .map((t) => ({ ...t, accuracy: t.n ? t.c / t.n : 0, level: t.n >= MIN_QUESTIONS ? (t.c / t.n >= STRONG_AT ? 'strong' : t.c / t.n < WEAK_BELOW ? 'weak' : 'average') : 'unknown' }))
    .sort((a, b) => b.accuracy - a.accuracy);
  const mostMissed = meta
    .filter((q) => q.answered > 0)
    .map((q) => ({ ...q, share: q.correct / q.answered }))
    .filter((q) => q.share < 1)
    .sort((a, b) => a.share - b.share || a.position - b.position)
    .slice(0, 5);
  const accuracies = report.map((p) => p.accuracy);
  return {
    people: report,
    topics,
    mostMissed,
    summary: {
      contestants: report.length,
      questions: total,
      averageAccuracy: accuracies.length ? Math.round(accuracies.reduce((a, b) => a + b, 0) / accuracies.length) : 0,
      hasTopics: new Set(meta.map((m) => m.category)).size > 1 || meta.some((m) => m.known && m.category !== 'General'),
    },
  };
}
