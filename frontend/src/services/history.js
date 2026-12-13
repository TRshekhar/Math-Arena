import { api } from './api';
import { useMockApi } from '../config/env';
import { sampleHistory } from '../content/sample.js';
import { pick, toItem, toList, unwrap } from '../utils/apiData';
import { getQuestion } from './questions';

const TYPE_LABEL = { test: 'Test', versus: 'Versus' };

// One row of GET /api/history.
export function mapHistory(row) {
  return {
    id: row.id,
    name: row.title || 'Untitled contest',
    date: row.endedAt || row.startedAt,
    type: TYPE_LABEL[row.contestType] || row.contestType || '',
    kind: row.contestType || '', // 'test' | 'versus'
    status: row.status || '',
    players: row.participants,
    capacity: row.capacity,
    questions: row.questions,
    winner: row.winner || '',
  };
}

export const HISTORY_PAGE_SIZE = 10;

// GET /api/history?page=&limit= -> { items, page, pages, total } (the server pages the list).
export async function listHistory({ page = 1, limit = HISTORY_PAGE_SIZE } = {}) {
  if (useMockApi) {
    const all = sampleHistory.map((row) => ({ ...row, type: row.mode, winner: row.result, status: 'finished' }));
    const pages = Math.max(1, Math.ceil(all.length / limit));
    const at = Math.min(Math.max(1, page), pages);
    return { items: all.slice((at - 1) * limit, at * limit), page: at, pages, total: all.length };
  }
  const body = unwrap(await api.get(`/history?page=${page}&limit=${limit}`));
  const items = toList(body).map(mapHistory);
  const total = Number(body?.total ?? items.length);
  const pages = Number(body?.pages ?? Math.max(1, Math.ceil(total / limit)));
  return { items, page: Number(body?.page ?? page), pages: Math.max(1, pages), total };
}

// GET /api/history/:id -> { contest, results, questions }
export async function getHistory(id) {
  if (useMockApi) {
    const row = sampleHistory.find((item) => String(item.id) === String(id));
    return row ? { contest: mapHistory({ id: row.id, title: row.name, contestType: 'test', status: 'finished', endedAt: row.date, participants: row.players, winner: row.result }), results: null, questions: [] } : null;
  }
  const body = toItem(await api.get(`/history/${id}`));
  if (!body) return null;
  const results = Array.isArray(body.results) ? body.results[0] || null : body.results || null;
  return {
    contest: { ...mapHistory(body.contest || {}), settings: body.contest?.settings || {} },
    results,
    questions: body.questions || [],
  };
}

// GET /api/history/:id/answers
export async function listAnswers(id) {
  if (useMockApi) return [];
  return toList(unwrap(await api.get(`/history/${id}/answers`))).map((row) => ({
    id: `${row.participantId}-${row.questionPosition}`,
    participantId: row.participantId,
    questionId: row.questionId,
    name: row.name,
    team: row.team,
    position: row.questionPosition,
    answer: row.answer,
    correct: row.correct,
    ms: row.responseTimeMs,
    speed: row.speedTag,
  }));
}

// The question bank entries behind a finished contest (topic, difficulty, options and the right answer, which the
// history rows do not carry). A question that was deleted since is simply missing from the result.
export async function getReviewQuestions(ids) {
  const found = new Map();
  if (useMockApi) return found;
  const unique = [...new Set(ids.filter((id) => id !== undefined && id !== null))];
  for (let at = 0; at < unique.length; at += 8) {
    const batch = await Promise.allSettled(unique.slice(at, at + 8).map((id) => getQuestion(id)));
    batch.forEach((result, i) => {
      if (result.status === 'fulfilled' && result.value) found.set(unique[at + i], result.value);
    });
  }
  return found;
}
