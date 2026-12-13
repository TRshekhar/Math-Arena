import { listHistory, getHistory, getReviewQuestions } from './history';
import { analyseHistory } from '../utils/insights';

const MAX_CONTESTS = 12; // the most recent finished contests that are looked at
const PARALLEL = 4;

async function inGroups(items, size, task) {
  const out = [];
  for (let i = 0; i < items.length; i += size) out.push(...(await Promise.all(items.slice(i, i + size).map(task))));
  return out;
}

// Reads the last finished contests (one call each), the topics of their questions, and works out the insights.
export async function loadInsights() {
  const list = await listHistory({ page: 1, limit: 20 });
  const finished = list.items.filter((item) => item.status === 'finished').slice(0, MAX_CONTESTS);
  const details = await inGroups(finished, PARALLEL, (item) => getHistory(item.id).catch(() => null));
  const contests = details
    .map((d, i) => (d ? { id: finished[i].id, name: finished[i].name, date: finished[i].date, kind: finished[i].kind, players: finished[i].players, questions: d.questions || [] } : null))
    .filter(Boolean);
  const ids = contests.flatMap((c) => c.questions.map((q) => q.questionId));
  const bank = await getReviewQuestions(ids).catch(() => new Map());
  const categoryOf = new Map([...bank].map(([id, q]) => [id, q.category]));
  return analyseHistory({ contests, categoryOf });
}
