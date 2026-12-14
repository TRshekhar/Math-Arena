import { api } from './api';
import { useMockApi } from '../config/env';
import { pick, toItem, toList } from '../utils/apiData';
import { mutating } from '../store/cache';

/*
  Contests (POST /api/contests, see API.md).
  contestType 'test'   : everyone plays on their own, 2 to 50 players.
  contestType 'versus' : two teams.
*/

// The body for POST /api/contests.
export function buildContestBody({ title, contestType, deviceMode = 'multi', pin, questionIds, settings }) {
  // A single-screen contest takes only these fields: no pin, no questions (the app picks them), no other settings.
  if (deviceMode === 'single') {
    return {
      title: title.trim(),
      contestType,
      deviceMode: 'single',
      ...(contestType === 'versus' ? { settings: { teamNames: settings.teamNames.map((name) => name.trim()) } } : {}),
    };
  }
  // Smart matching is the server's behaviour already, so only turning it off is sent (nothing new goes out by default).
  const common = { autoAdvance: Boolean(settings.autoAdvance), ...(settings.smartGrading === false ? { smartGrading: false } : {}) };
  return {
    title: title.trim(),
    contestType,
    deviceMode, // 'single' is played on one screen: unlimited, and not counted in the daily limit
    pin: pin.trim(),
    questionIds, // numbers, in the order they will be asked
    settings:
      contestType === 'test'
        ? { ...common, maxParticipants: Number(settings.maxParticipants) }
        : {
            ...common,
            teamSize: Number(settings.teamSize),
            teamNames: settings.teamNames.map((name) => name.trim()),
            otherTeamCanAnswer: Boolean(settings.otherTeamCanAnswer),
            lockTeammates: Boolean(settings.lockTeammates),
          },
  };
}

export function mapContest(row) {
  if (!row) return null;
  return {
    id: pick(row, 'id'),
    name: pick(row, 'title') || '',
    type: pick(row, 'contestType'),
    status: pick(row, 'status'),
    deviceMode: pick(row, 'deviceMode') || 'multi',
    winner: pick(row, 'winner') || '',
    joinCode: pick(row, 'joinCode'),
    joinPath: pick(row, 'joinPath'),
    participants: pick(row, 'numParticipants'),
    questions: Array.isArray(row.questions) ? row.questions : [],
    questionCount: Array.isArray(row.questions) ? row.questions.length : Number(pick(row, 'numQuestions', 'questionCount', 'questionsCount', 'questions_count') ?? 0),
    raw: row,
  };
}

// Open contests: scheduled or live.
export async function listContests() {
  if (useMockApi) return [];
  return toList(await api.get('/contests?limit=20')).map(mapContest);
}

export async function getContest(id) {
  return mapContest(toItem(await api.get(`/contests/${id}`), ['contest']));
}

async function createContestRaw(details) {
  if (useMockApi) {
    await new Promise((resolve) => setTimeout(resolve, 400));
    return { id: `c${Date.now()}`, name: details.title.trim(), joinCode: 'BLZ482', type: details.contestType, deviceMode: details.deviceMode || 'multi', status: 'scheduled', questions: [] };
  }
  const body = buildContestBody(details);
  try {
    return mapContest(toItem(await api.post('/contests', body), ['contest']));
  } catch (error) {
    // A server that does not know settings.smartGrading refuses the request. Create the contest without it and say so.
    if (body.settings.smartGrading === false && (error.status === 400 || error.status === 422)) {
      const { smartGrading, ...rest } = body.settings;
      const saved = mapContest(toItem(await api.post('/contests', { ...body, settings: rest }), ['contest']));
      return { ...saved, gradingNotSaved: true };
    }
    throw error;
  }
}

async function updateContestRaw(id, patch) {
  return mapContest(toItem(await api.patch(`/contests/${id}`, patch), ['contest']));
}

async function cancelContestRaw(id) {
  return api.del(`/contests/${id}`);
}

async function duplicateContestRaw(id, patch = {}) {
  return mapContest(toItem(await api.post(`/contests/${id}/duplicate`, patch), ['contest']));
}

export const createContest = mutating(createContestRaw, 'contests', 'profile', 'history');
export const updateContest = mutating(updateContestRaw, 'contests', 'profile', 'history');
export const cancelContest = mutating(cancelContestRaw, 'contests', 'profile', 'history');
export const duplicateContest = mutating(duplicateContestRaw, 'contests', 'profile', 'history');
