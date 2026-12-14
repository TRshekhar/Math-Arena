import { api } from './api';
import { useMockApi } from '../config/env';
import { unwrap } from '../utils/apiData';
import { mutating } from '../store/cache';

/*
  Single-screen contests (API.md section 8). The contest is created with deviceMode 'single', then:
  scheduled -> start -> live -> end -> finished   (or cancel -> cancelled)
  The server keeps only the summary: title, times, team names and the winner. The questions are picked
  from the question bank in this app, and the timer, the judging and the scores all run on screen.
  A wrong move returns 409 BAD_STATE, and a multi-device contest sent here returns 409 WRONG_MODE.
*/

const base = (id) => `/contests/${id}/screen`;
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Current state. Used to carry on after a reload.
export async function getScreen(id) {
  if (useMockApi) return null;
  return unwrap(await api.get(base(id)));
}

// teamNames: ['Red', 'Blue'] (versus only). The body is optional; nothing else is accepted.
async function startScreenRaw(id, teamNames) {
  if (useMockApi) {
    await pause(250);
    return { status: 'live' };
  }
  return unwrap(await api.post(`${base(id)}/start`, teamNames ? { teamNames } : {}));
}

// winner: a team name, 'draw', a player name (test contest) or null. A versus winner must be one of the two team names or 'draw'.
async function endScreenRaw(id, { winner = null, teamNames } = {}) {
  if (useMockApi) {
    await pause(250);
    return { status: 'finished', winner };
  }
  return unwrap(await api.post(`${base(id)}/end`, { winner, ...(teamNames ? { teamNames } : {}) }));
}

async function cancelScreenRaw(id) {
  if (useMockApi) return { status: 'cancelled' };
  return unwrap(await api.post(`${base(id)}/cancel`));
}

export const startScreen = mutating(startScreenRaw, 'contests');
export const endScreen = mutating(endScreenRaw, 'contests', 'profile', 'history');
export const cancelScreen = mutating(cancelScreenRaw, 'contests', 'profile', 'history');
