import { gradeAnswer } from '../utils/grading';
/*
  Arena engine for single-device Versus. Pure functions, no React, no timers.
  The contest runs on one screen with a team on each side. Answers are checked automatically.

  phases: 'intro' -> 'question' -> 'reveal' -> (next question) -> 'done'
  teams : 'blue' (team 1, left side) and 'red' (team 2, right side)
  Each team answers on its own side of the screen. The engine checks the answer itself.
*/

export const BASE_POINTS = 100;
export const SPEED_BONUS = 50; // extra points for answering with all the time left; fades to 0 at the end
export const TIME_STEP = 5;

// Majority rule (single and multi device): the first team to answer more than half the questions
// correctly, that is floor(n / 2) + 1, wins and the contest ends there.
export const winTarget = (total) => Math.floor(total / 2) + 1;

export function clinchedTeam(stats, total) {
  const target = winTarget(total);
  if (stats.blue.correct >= target) return 'blue';
  if (stats.red.correct >= target) return 'red';
  return null;
}

// Winner: more correct answers. If level, more points. If still level, a draw.
export function decideWinner(stats, scores) {
  if (stats.blue.correct !== stats.red.correct) return stats.blue.correct > stats.red.correct ? 'blue' : 'red';
  if (scores.blue !== scores.red) return scores.blue > scores.red ? 'blue' : 'red';
  return 'draw';
}

// True when the contest cannot go on: a team has the majority, or the last question is done.
export const isFinished = (state) => Boolean(clinchedTeam(state.stats, state.total)) || state.index + 1 >= state.total;

export const otherTeam = (team) => (team === 'blue' ? 'red' : 'blue');

// resume (optional) carries on a contest that is already live on the server: { index, scores, stats }.
export function initialState(questions, defaultSeconds, resume) {
  const index = resume ? resume.index : 0;
  return {
    phase: !resume ? 'intro' : index >= questions.length || clinchedTeam(resume.stats, questions.length) ? 'done' : 'question',
    index: Math.min(index, Math.max(0, questions.length - 1)),
    total: questions.length,
    secondsLeft: secondsFor(questions[Math.min(index, questions.length - 1)], defaultSeconds),
    scores: resume ? resume.scores : { blue: 0, red: 0 },
    answers: { blue: null, red: null }, // what each team locked in on this question
    times: { blue: null, red: null }, // milliseconds each team took to answer
    tried: [], // teams that already answered wrongly on this question
    winner: null, // team that got this question right, or null
    pop: null, // { team, points, secs } shown after a correct answer
    stats: resume ? resume.stats : { blue: { correct: 0, wrong: 0 }, red: { correct: 0, wrong: 0 } },
    log: [], // one entry per question
  };
}

// MCQ: the option key must match. Written: close enough counts (case, punctuation, a spelling slip, 7 for seven).
export function isCorrect(question, value, smart = true) {
  if (question?.questionType === 'subjective') return gradeAnswer(value, question.correctAnswer, { strict: smart === false }).accepted;
  return String(value) === String(question?.correctAnswer);
}

export const secondsFor = (question, fallback) => Math.max(5, Number(question?.defaultTimeSeconds) || fallback);

export function pointsFor(secondsLeft, totalSeconds) {
  const ratio = totalSeconds > 0 ? Math.max(0, Math.min(1, secondsLeft / totalSeconds)) : 0;
  return BASE_POINTS + Math.round(SPEED_BONUS * ratio);
}

// Moves to reveal and records the question in the log.
function reveal(state, { winner = null, pop = null, scores = state.scores, stats = state.stats }) {
  return {
    ...state,
    phase: 'reveal',
    winner,
    pop,
    scores,
    stats,
    log: [...state.log, { index: state.index, winner, points: pop?.points || 0, answers: state.answers, times: state.times }],
  };
}

/*
  actions:
    { type: 'start' }
    { type: 'tick' }
    { type: 'time', delta }                        host adds or removes seconds
    { type: 'answer', team, value, question, totalSeconds, otherCanAnswer, smartGrading }   a team locks in an answer
    { type: 'skip' }                               nobody got it, show the answer
    { type: 'next', questions, defaultSeconds }
*/
export function reduce(state, action) {
  switch (action.type) {
    case 'start':
      return state.phase === 'intro' ? { ...state, phase: 'question' } : state;

    case 'tick': {
      if (state.phase !== 'question') return state;
      if (state.secondsLeft <= 1) return reveal({ ...state, secondsLeft: 0 }, {});
      return { ...state, secondsLeft: state.secondsLeft - 1 };
    }

    case 'time': {
      if (state.phase !== 'question') return state;
      return { ...state, secondsLeft: Math.max(1, state.secondsLeft + action.delta) };
    }

    case 'answer': {
      const { team, value } = action;
      if (state.phase !== 'question' || state.answers[team] !== null) return state;
      const answers = { ...state.answers, [team]: value };
      const times = { ...state.times, [team]: Math.max(0, (action.totalSeconds - state.secondsLeft) * 1000) };
      if (isCorrect(action.question, value, action.smartGrading)) {
        const points = pointsFor(state.secondsLeft, action.totalSeconds);
        const scores = { ...state.scores, [team]: state.scores[team] + points };
        const stats = { ...state.stats, [team]: { ...state.stats[team], correct: state.stats[team].correct + 1 } };
        return reveal({ ...state, answers, times }, { winner: team, pop: { team, points, secs: action.totalSeconds - state.secondsLeft }, scores, stats });
      }
      const stats = { ...state.stats, [team]: { ...state.stats[team], wrong: state.stats[team].wrong + 1 } };
      const tried = [...state.tried, team];
      const next = { ...state, answers, times, tried };
      if (!action.otherCanAnswer || tried.length >= 2) return reveal(next, { stats });
      return { ...next, stats };
    }

    // The server judges and scores every answer too. Its scores replace the on-screen ones once it replies.
    case 'sync': {
      const pop = state.pop && action.points != null ? { ...state.pop, points: action.points } : state.pop;
      return { ...state, scores: action.scores, pop };
    }

    case 'skip':
      return state.phase === 'question' ? reveal(state, {}) : state;

    case 'next': {
      if (state.phase !== 'reveal') return state;
      const index = state.index + 1;
      if (isFinished(state)) return { ...state, phase: 'done' };
      return {
        ...state,
        phase: 'question',
        index,
        secondsLeft: secondsFor(action.questions[index], action.defaultSeconds),
        answers: { blue: null, red: null },
        times: { blue: null, red: null },
        tried: [],
        winner: null,
        pop: null,
      };
    }

    default:
      return state;
  }
}

// Positive when blue leads. Used for the rope in the tug of war, as a share from -1 to 1.
export function ropeBalance(scores, total) {
  const lead = scores.blue - scores.red;
  const scale = Math.max(300, total * (BASE_POINTS + SPEED_BONUS) * 0.5);
  return Math.max(-1, Math.min(1, lead / scale));
}

