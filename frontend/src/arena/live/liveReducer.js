import { addAnswer } from './stats';

/*
  Everything the organiser's live screen knows, built from the server events in SOCKETS.md section 5.
  phase: lobby -> intro -> countdown -> question -> review -> ended
*/
export const initialLive = {
  status: 'connecting', // connecting | ready | offline | error
  error: '',
  phase: 'lobby',
  settings: {},
  participants: [],
  total: 0,
  offset: 0, // serverNow - Date.now()
  countdown: null, // { number, total, startsAt }
  question: null, // includes correctAnswer
  answers: [], // answers given to the current question
  bubbles: [], // { id, name, team, at } names that pop up when someone answers correctly
  scores: { 1: 0, 2: 0 },
  hands: [], // hand entries from the server: { participantId, name, team, message, state, raisedAt, loweredAt, loweredBy }
  handAlert: null, // the newest raise, so the quick ball can pop up once
  stats: {}, // per player
  result: null, // last question:result
  nextAt: null,
  paused: false,
  pausedLeft: 0, // ms left when the battle was paused
  ended: null, // { resultsUrl, reason, results }
  // Self-paced test contest (see BACKEND-CHANGES.md "Self-paced test"): every contestant moves through the questions alone.
  test: null, // { timing, totalSeconds, questionSeconds, totalEndsAt, questions: [{ index, number, text, options, correctAnswer, ... }] }
  progress: {}, // participantId -> { attempted, total, current, finished }
  reports: [], // questions contestants reported
  reportAlert: null, // the newest report, so a toast can show once
};

// A test payload from the server, with the question numbers filled in.
const readTest = (t) => ({
  timing: ['total', 'perQuestion', 'both'].includes(t.timing || t.mode) ? t.timing || t.mode : 'total',
  totalSeconds: t.totalSeconds ?? null,
  questionSeconds: t.questionSeconds ?? null,
  totalEndsAt: t.totalEndsAt ?? null,
  questions: (t.questions || []).map((q, i) => ({ ...q, index: q.index ?? i, number: q.number ?? (q.index ?? i) + 1 })),
});

// Attempted counts that ride along on participant rows.
const progressFrom = (list, current) => {
  const next = { ...current };
  (list || []).forEach((row) => {
    if (row && row.id != null && row.attempted != null) next[row.id] = { ...next[row.id], attempted: row.attempted, total: row.total ?? next[row.id]?.total, current: row.current ?? next[row.id]?.current, finished: Boolean(row.finished) };
  });
  return next;
};

const syncOffset = (state, serverNow) => (typeof serverNow === 'number' ? { ...state, offset: serverNow - Date.now() } : state);

// Team totals from a result or snapshot, if the server sends them. Shape: [{ team, score }].
const scoresFrom = (teams, fallback) => {
  if (!Array.isArray(teams)) return fallback;
  const next = { ...fallback };
  teams.forEach((t) => {
    if ((t.team === 1 || t.team === 2) && typeof t.score === 'number') next[t.team] = t.score;
  });
  return next;
};

export function liveReducer(state, action) {
  const p = action.payload || {};
  switch (action.type) {
    case 'status':
      return { ...state, status: action.status, error: action.error ?? state.error };

    // A full picture from admin:open / admin:state. Also used after a reconnect.
    case 'snapshot': {
      const snap = p;
      let next = syncOffset({ ...state, status: 'ready', error: '', settings: snap.settings || state.settings, participants: snap.participants || state.participants, hands: snap.hands || state.hands }, snap.serverNow);
      next = { ...next, scores: scoresFrom(snap.teams, next.scores) };
      if (snap.paused) next = { ...next, paused: true, pausedLeft: Number(snap.paused.remainingMs ?? snap.paused.totalRemainingMs ?? snap.test?.totalRemainingMs) || 0 };
      next = { ...next, progress: progressFrom(snap.participants, next.progress), reports: Array.isArray(snap.reports) ? snap.reports : next.reports };
      if (snap.test && !snap.ended) return syncOffset({ ...next, phase: 'test', test: readTest(snap.test), total: snap.test.questions?.length ?? next.total }, snap.serverNow);
      if (snap.ended) return { ...next, phase: 'ended', ended: typeof snap.ended === 'object' ? snap.ended : { resultsUrl: snap.resultsUrl } };
      if (snap.question) {
        // A snapshot can describe the question a little differently from question:show: fill in what the clock needs.
        const q = snap.question;
        const index = q.index ?? (q.number != null ? q.number - 1 : snap.questionIndex);
        const question = { ...q, index, endsAt: q.endsAt ?? snap.endsAt ?? snap.timing?.endsAt, limitSeconds: q.limitSeconds ?? snap.limitSeconds ?? snap.timing?.limitSeconds };
        return { ...next, phase: 'question', question, total: q.total ?? next.total };
      }
      if (snap.countdown) return { ...next, phase: 'countdown', countdown: snap.countdown };
      if (snap.result) return { ...next, phase: 'review', result: snap.result };
      // The snapshot may name the phase itself; otherwise any sign that the contest began means "running".
      const named = String(snap.phase || snap.status || '').toLowerCase();
      if (['countdown', 'question', 'review'].includes(named)) return { ...next, phase: named === 'question' ? 'waiting' : named };
      if (named === 'ended' || named === 'finished') return { ...next, phase: 'ended', ended: { resultsUrl: snap.resultsUrl || null } };
      if (snap.started || snap.startedAt || ['live', 'running', 'started'].includes(named)) return { ...next, phase: 'waiting' };
      return next;
    }

    case 'participants':
      return { ...state, participants: p.participants || state.participants, progress: progressFrom(p.participants, state.progress) };

    // Self-paced test: the whole test arrives at once (organiser copy includes the right answers).
    case 'test:state': {
      const t = p.test || p;
      if (!t || !Array.isArray(t.questions)) return state;
      return syncOffset({ ...state, phase: 'test', test: readTest(t), total: t.questions.length, paused: false }, p.serverNow ?? t.serverNow);
    }
    case 'test:time':
      if (!state.test) return state;
      return syncOffset({ ...state, test: { ...state.test, totalEndsAt: p.totalEndsAt ?? state.test.totalEndsAt, totalSeconds: p.totalSeconds ?? state.test.totalSeconds, questionSeconds: p.questionSeconds ?? state.test.questionSeconds } }, p.serverNow);
    case 'progress': {
      if (p.participantId == null) return state;
      return { ...state, progress: { ...state.progress, [p.participantId]: { attempted: p.attempted ?? 0, total: p.total, current: p.current, finished: Boolean(p.finished) } } };
    }
    case 'report': {
      const report = p.report;
      if (!report) return state;
      const known = state.reports.some((r) => r.id != null && r.id === report.id);
      return { ...state, reports: known ? state.reports : [...state.reports, report], reportAlert: known ? state.reportAlert : { report, key: Date.now() } };
    }
    case 'participant:add': {
      const person = p.participant;
      if (!person) return state;
      const has = state.participants.some((x) => x.id === person.id);
      return { ...state, participants: has ? state.participants.map((x) => (x.id === person.id ? { ...x, ...person } : x)) : [...state.participants, person] };
    }

    case 'started':
      return { ...state, phase: 'intro', total: p.totalQuestions ?? state.total, stats: {}, scores: { 1: 0, 2: 0 }, ended: null, test: null, progress: {}, reports: [], reportAlert: null };

    case 'countdown':
      return syncOffset({ ...state, phase: 'countdown', countdown: p, total: p.total ?? state.total }, p.serverNow);

    case 'question':
      return syncOffset({ ...state, phase: 'question', question: p, answers: [], bubbles: [], result: null, paused: false, total: p.total ?? state.total }, p.serverNow);

    case 'time':
      if (!state.question) return state;
      if (p.index !== undefined && state.question.index !== undefined && p.index !== state.question.index) return state;
      return syncOffset({ ...state, question: { ...state.question, endsAt: p.endsAt ?? state.question.endsAt, limitSeconds: p.limitSeconds ?? state.question.limitSeconds } }, p.serverNow);

    case 'answer': {
      if (state.question && p.questionIndex !== undefined && p.questionIndex !== state.question.index) return state;
      const scores = p.correct && (p.team === 1 || p.team === 2) ? { ...state.scores, [p.team]: state.scores[p.team] + (p.points || 0) } : state.scores;
      const bubbles = p.correct ? [...state.bubbles, { id: `${p.participantId}-${Date.now()}`, name: p.name, team: p.team, at: Date.now() }] : state.bubbles;
      return {
        ...state,
        answers: [...state.answers, p],
        bubbles,
        scores,
        stats: addAnswer(state.stats, p, state.question?.limitSeconds || 0),
      };
    }

    case 'bubble:remove':
      return { ...state, bubbles: state.bubbles.filter((b) => b.id !== action.id) };

    case 'result':
      return syncOffset({ ...state, phase: 'review', result: p, scores: scoresFrom(p.teams, state.scores), nextAt: p.nextIn ? Date.now() + p.nextIn * 1000 : null }, p.serverNow);

    // contest:paused { remainingMs } / contest:resumed { endsAt? | startsAt? } (SOCKETS.md section 5)
    case 'paused': {
      const on = Boolean(p.paused ?? action.paused);
      if (on) return syncOffset({ ...state, paused: true, pausedLeft: Number(p.remainingMs ?? p.totalRemainingMs ?? state.pausedLeft) || 0 }, p.serverNow);
      let next = syncOffset({ ...state, paused: false }, p.serverNow);
      if (p.endsAt && next.question) next = { ...next, question: { ...next.question, endsAt: p.endsAt } };
      if ((p.totalEndsAt || p.endsAt) && next.test) next = { ...next, test: { ...next.test, totalEndsAt: p.totalEndsAt || p.endsAt } };
      if (p.startsAt && next.countdown) next = { ...next, countdown: { ...next.countdown, startsAt: p.startsAt } };
      return next;
    }

    // hand:raised / hand:lowered { hand, raisedCount, updated } (SOCKETS.md "Hand raise"). The server keeps one
    // entry per player and keeps it after the hand goes down, so the list shows who raised and who lowered.
    case 'hand:event': {
      const hand = p.hand;
      if (!hand) return state;
      const key = hand.participantId ?? hand.id;
      const known = state.hands.some((h) => (h.participantId ?? h.id) === key);
      const hands = known ? state.hands.map((h) => ((h.participantId ?? h.id) === key ? hand : h)) : [...state.hands, hand];
      const fresh = p.raised && !p.updated && hand.state === 'raised';
      return { ...state, hands, handAlert: fresh ? { hand, key: Date.now() } : state.handAlert };
    }
    case 'hands:set':
      return { ...state, hands: Array.isArray(p.hands) ? p.hands : state.hands };
    case 'participant:remove':
      return { ...state, participants: state.participants.filter((x) => x.id !== p.participantId) };

    case 'ended':
      return { ...state, phase: 'ended', ended: p, scores: scoresFrom(p.results?.teams, state.scores) };

    default:
      return state;
  }
}
