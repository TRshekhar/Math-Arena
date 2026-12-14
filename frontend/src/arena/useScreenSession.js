import { useCallback, useEffect, useRef, useState } from 'react';
import { cancelScreen, endScreen, getScreen, startScreen } from '../services/screen';
import { decideWinner } from './engine';
import { clearLocal, saveProgress } from '../utils/screenLocal';

const trim = (text) => String(text).trim();

// The two team names, in the order the server keeps them (team 1 then team 2).
export const teamNamesFor = (names) => [trim(names.blue), trim(names.red)];

/*
  Keeps the server in step with a single-screen contest (API.md section 8):
    begin()   starts it on the server ({ teamNames }), then play starts
    finish()  ends it with the winner, or cancels it if no question was played
  The server stores only the summary. Questions, timer and scores run here, and how far the contest got
  is kept on this device so a reload carries on from the same question.
*/
export function useScreenSession({ contest, names, state, actions, ended }) {
  const done = useRef(false);
  const latest = useRef({});
  latest.current = { state, names };

  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState('');
  const [saveStatus, setSaveStatus] = useState('idle'); // idle | saving | saved | error | skipped

  const live = Boolean(contest?.id);
  const versus = (contest?.type || 'versus') === 'versus';

  // Remember how far the contest got (one entry per finished question).
  useEffect(() => {
    if (!live || state.phase === 'intro' || state.phase === 'done' || state.log.length === 0) return;
    saveProgress(contest.id, { index: state.log.length, scores: state.scores, stats: state.stats });
  }, [live, contest?.id, state.phase, state.log.length, state.scores, state.stats]);

  const begin = useCallback(async () => {
    if (!live) {
      actions.start();
      return;
    }
    setStarting(true);
    setStartError('');
    try {
      await startScreen(contest.id, versus ? teamNamesFor(names) : undefined);
      actions.start();
    } catch (error) {
      // 409: it may already be live (a start whose answer was lost). Carry on if the server says so.
      let alreadyLive = false;
      if (error.status === 409) {
        try {
          alreadyLive = (await getScreen(contest.id))?.status === 'live';
        } catch {
          alreadyLive = false;
        }
      }
      if (alreadyLive) actions.start();
      else setStartError(error.message || 'Could not start the contest.');
    } finally {
      setStarting(false);
    }
  }, [live, versus, contest?.id, names, actions]);

  const finish = useCallback(async () => {
    if (!live) {
      setSaveStatus('skipped');
      return;
    }
    setSaveStatus('saving');
    try {
      if (!done.current) {
        const { state: now, names: teams } = latest.current;
        if (now.log.length === 0) {
          await cancelScreen(contest.id);
        } else {
          const outcome = decideWinner(now.stats, now.scores);
          const winner = !versus ? null : outcome === 'draw' ? 'draw' : teams[outcome];
          await endScreen(contest.id, { winner, ...(versus ? { teamNames: teamNamesFor(teams) } : {}) });
        }
        done.current = true;
        clearLocal(contest.id);
      }
      setSaveStatus('saved');
    } catch (error) {
      // 409 BAD_STATE: it is no longer live (already ended, so a retry has nothing left to save).
      if (error.status === 409) {
        done.current = true;
        clearLocal(contest.id);
        setSaveStatus('saved');
      } else {
        setSaveStatus('error');
      }
    }
  }, [live, versus, contest?.id]);

  const finished = state.phase === 'done' || ended;
  const started = useRef(false);
  useEffect(() => {
    if (finished && !started.current) {
      started.current = true;
      finish();
    }
  }, [finished, finish]);

  return { begin, starting, startError, saveStatus, retry: finish };
}
