import { api } from './api';
import { useMockApi } from '../config/env';
import { toItem, toList, unwrap } from '../utils/apiData';
import { mutating } from '../store/cache';

/*
  Question bank. questionType is 'mcq' or 'subjective' (see content/contest.js).
  Deleting moves a question to the bin; permanent delete removes it for good.
  In demo mode questions are kept in this browser only.
*/

const MOCK_KEY = 'bb_mock_questions';
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function readMock() {
  try {
    return JSON.parse(localStorage.getItem(MOCK_KEY)) || [];
  } catch {
    return [];
  }
}
function writeMock(list) {
  try {
    localStorage.setItem(MOCK_KEY, JSON.stringify(list));
  } catch {
    /* storage unavailable */
  }
}

export async function listQuestions(params = {}) {
  if (useMockApi) {
    await pause(150);
    return readMock();
  }
  const query = new URLSearchParams(params).toString();
  return toList(await api.get(`/questions${query ? `?${query}` : ''}`), ['questions']);
}

// All of the account's questions. The API sends them in pages of up to 100, so this reads every page.
export async function listAllQuestions() {
  if (useMockApi) return listQuestions();
  const items = [];
  for (let page = 1; page <= 50; page += 1) {
    const body = unwrap(await api.get(`/questions?limit=100&page=${page}`));
    items.push(...toList(body));
    if (!body || Array.isArray(body) || page >= (body.pages || 1)) break;
  }
  return items;
}

export async function getQuestion(id) {
  return toItem(await api.get(`/questions/${id}`), ['question']);
}

async function createQuestionRaw(body) {
  if (useMockApi) {
    await pause(250);
    const item = { id: `q${Date.now()}`, ...body, createdAt: new Date().toISOString() };
    writeMock([item, ...readMock()]);
    return item;
  }
  return toItem(await api.post('/questions', body), ['question']);
}

async function updateQuestionRaw(id, patch) {
  if (useMockApi) {
    await pause(250);
    const list = readMock().map((item) => (item.id === id ? { ...item, ...patch } : item));
    writeMock(list);
    return list.find((item) => item.id === id);
  }
  return toItem(await api.patch(`/questions/${id}`, patch), ['question']);
}

async function deleteQuestionRaw(id) {
  if (useMockApi) {
    await pause(150);
    writeMock(readMock().filter((item) => item.id !== id));
    return {};
  }
  return api.del(`/questions/${id}`);
}

export async function listDeletedQuestions(type) {
  return toList(await api.get(`/questions/deleted?type=${encodeURIComponent(type)}`), ['questions']);
}

async function restoreQuestionRaw(id) {
  return api.post(`/questions/${id}/restore`);
}

async function deleteQuestionForeverRaw(id) {
  return api.del(`/questions/${id}/permanent`);
}

export const createQuestion = mutating(createQuestionRaw, 'questions');

export const updateQuestion = mutating(updateQuestionRaw, 'questions');

export const deleteQuestion = mutating(deleteQuestionRaw, 'questions');

export const restoreQuestion = mutating(restoreQuestionRaw, 'questions');

export const deleteQuestionForever = mutating(deleteQuestionForeverRaw, 'questions');
