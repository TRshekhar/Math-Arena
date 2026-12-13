import { api } from './api';
import { useMockApi } from '../config/env';
import { unwrap } from '../utils/apiData';
import { mutating } from '../store/cache';

/*
  Single-screen contests (API.md section 8). The contest is created with deviceMode 'single', then:
  scheduled -> start -> live -> answers (once per question) -> end -> finished   (or cancel -> cancelled)
  The app judges answers on screen so play is instant; the server judges and scores them again and keeps the history.
*/

const base = (id) => `/contests/${id}/screen`;
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Current state. Used to carry on after a reload.
export async function getScreen(id) {
  if (useMockApi) return null;
  return unwrap(await api.get(base(id)));
}

// participants: [{ name, team: 1 | 2 }]. Returns the contest with the participant ids.
async function startScreenRaw(id, participants) {
  if (useMockApi) {
    await pause(250);
    return { status: 'live', participants: participants.map((p, index) => ({ id: index + 1, ...p, score: 0 })) };
  }
  return unwrap(await api.post(`${base(id)}/start`, { participants }));
}

// answers: [{ participantId, answer, responseTimeMs }]. answer null means the time ran out.
// Safe to send twice: a participant already saved for that question is skipped.
export async function recordAnswers(id, position, answers) {
  if (useMockApi) {
    await pause(120);
    return null;
  }
  return unwrap(await api.post(`${base(id)}/questions/${position}/answers`, { answers }));
}

async function endScreenRaw(id) {
  if (useMockApi) {
    await pause(250);
    return { status: 'finished' };
  }
  return unwrap(await api.post(`${base(id)}/end`));
}

async function cancelScreenRaw(id) {
  if (useMockApi) return { status: 'cancelled' };
  return unwrap(await api.post(`${base(id)}/cancel`));
}

export const startScreen = mutating(startScreenRaw, 'contests');
export const endScreen = mutating(endScreenRaw, 'contests', 'profile', 'history');
export const cancelScreen = mutating(cancelScreenRaw, 'contests', 'profile', 'history');
