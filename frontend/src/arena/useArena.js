import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { initialState, reduce, secondsFor } from './engine';

export const AUTO_ADVANCE_SECONDS = 3;

/*
  Runs one single-device contest: the clock, scoring and the automatic next question.
  questions : the chosen questions in order
  options   : { defaultSeconds, autoAdvance, otherCanAnswer, smartGrading }
*/
export function useArena(questions, { defaultSeconds, autoAdvance, otherCanAnswer, smartGrading = true, resume }) {
  const [state, dispatch] = useReducer(reduce, undefined, () => initialState(questions, defaultSeconds, resume));
  const [countdown, setCountdown] = useState(AUTO_ADVANCE_SECONDS);
  const startedAt = useRef(null);

  const question = questions[state.index];
  const totalSeconds = secondsFor(question, defaultSeconds);

  // Clock: one tick per second while a question is open.
  useEffect(() => {
    if (state.phase !== 'question') return undefined;
    const id = setInterval(() => dispatch({ type: 'tick' }), 1000);
    return () => clearInterval(id);
  }, [state.phase, state.index]);

  // Automatic next question after a short countdown.
  const latest = useRef({ questions, defaultSeconds });
  latest.current = { questions, defaultSeconds };
  useEffect(() => {
    if (state.phase !== 'reveal' || !autoAdvance) return undefined;
    setCountdown(AUTO_ADVANCE_SECONDS);
    const id = setInterval(() => {
      setCountdown((n) => {
        if (n <= 1) {
          clearInterval(id);
          dispatch({ type: 'next', ...latest.current });
          return AUTO_ADVANCE_SECONDS;
        }
        return n - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [state.phase, state.index, autoAdvance]);

  const actions = useMemo(
    () => ({
      start: () => {
        startedAt.current = startedAt.current || new Date().toISOString();
        dispatch({ type: 'start' });
      },
      addTime: (delta) => dispatch({ type: 'time', delta }),
      answer: (team, value) => dispatch({ type: 'answer', team, value, question, totalSeconds, otherCanAnswer, smartGrading }),
      skip: () => dispatch({ type: 'skip' }),
      sync: (scores, points) => dispatch({ type: 'sync', scores, points }),
      next: () => dispatch({ type: 'next', questions, defaultSeconds }),
    }),
    [question, totalSeconds, otherCanAnswer, smartGrading, questions, defaultSeconds],
  );

  const stable = useCallback(() => actions, [actions]);
  return { state, question, totalSeconds, countdown, startedAt, actions: stable() };
}
