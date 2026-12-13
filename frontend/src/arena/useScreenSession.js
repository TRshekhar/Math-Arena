import { useCallback, useEffect, useRef, useState } from 'react';
import { cancelScreen, endScreen, recordAnswers, startScreen } from '../services/screen';

const trim = (text) => String(text).trim().slice(0, 30);

// The server wants unique player names, not case sensitive. Two teams may have been given the same name.
export function participantsFor(names) {
  const blue = trim(names.blue);
  let red = trim(names.red);
  if (red.toLowerCase() === blue.toLowerCase()) red = `${red.slice(0, 28)} 2`;
  return [{ name: blue, team: 1 }, { name: red, team: 2 }];
}

/*
  Keeps the server in step with a single-screen contest (API.md section 8):
    begin()   starts it on the server, then play starts
    each finished question is sent in the background, one after another
    finish()  waits for those, then ends the contest (or cancels it if no question was played)
  A request that fails is kept and sent again later, so no answer is lost. Sending one twice is safe.
*/
export function useScreenSession({ contest, names, resumeIds, state, actions, ended }) {
  const ids = useRef(resumeIds || null); // { blue, red } participant ids
  const chain = useRef(Promise.resolve());
  const failed = useRef([]);
  const queued = useRef(state.log.length);
  const done = useRef(false);
  const latest = useRef({});
  latest.current = { state, actions };

  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState('');
  const [unsaved, setUnsaved] = useState(0);
  const [saveStatus, setSaveStatus] = useState('idle'); // idle | saving | saved | error | skipped

  const live = Boolean(contest?.id);

  const postRound = useCallback(
    async (round) => {
      const body = ['blue', 'red'].map((team) => {
        const value = round.answers[team];
        return value == null
          ? { participantId: ids.current[team], answer: null }
          : { participantId: ids.current[team], answer: String(value), responseTimeMs: Math.round(round.times?.[team] ?? 0) };
      });
      const reply = await recordAnswers(contest.id, round.index + 1, body);
      if (reply?.participants) {
        const score = (team) => reply.participants.find((p) => p.id === ids.current[team])?.score;
        const blue = score('blue');
        const red = score('red');
        if (blue != null && red != null) {
          const winnerPoints = round.winner ? reply.results?.find((r) => r.participantId === ids.current[round.winner])?.points : null;
          latest.current.actions.sync({ blue, red }, winnerPoints);
        }
      }
    },
    [contest?.id],
  );

  // Send each question as soon as it is over.
  useEffect(() => {
    if (!live || !ids.current) return;
    while (queued.current < state.log.length) {
      const round = state.log[queued.current];
      queued.current += 1;
      chain.current = chain.current
        .then(() => postRound(round))
        .catch(() => {
          failed.current.push(round);
          setUnsaved(failed.current.length);
        });
    }
  }, [live, state.log, postRound]);

  // Sends what is still waiting. True when everything is saved.
  const flush = useCallback(async () => {
    await chain.current;
    const list = failed.current;
    failed.current = [];
    for (const round of list) {
      try {
        await postRound(round);
      } catch {
        failed.current.push(round);
      }
    }
    setUnsaved(failed.current.length);
    return failed.current.length === 0;
  }, [postRound]);

  const begin = useCallback(async () => {
    if (!live || ids.current) {
      actions.start();
      return;
    }
    setStarting(true);
    setStartError('');
    try {
      const reply = await startScreen(contest.id, participantsFor(names));
      const player = (team) => (reply?.participants || []).find((p) => p.team === team);
      ids.current = { blue: player(1)?.id, red: player(2)?.id };
      actions.start();
    } catch (error) {
      setStartError(error.message || 'Could not start the contest.');
    } finally {
      setStarting(false);
    }
  }, [live, contest?.id, names, actions]);

  const finish = useCallback(async () => {
    if (!live || !ids.current) {
      setSaveStatus('skipped');
      return;
    }
    setSaveStatus('saving');
    try {
      if (!(await flush())) throw new Error('unsaved');
      if (!done.current) {
        if (latest.current.state.log.length === 0) await cancelScreen(contest.id);
        else await endScreen(contest.id);
        done.current = true;
      }
      setSaveStatus('saved');
    } catch {
      setSaveStatus('error');
    }
  }, [live, contest?.id, flush]);

  const finished = state.phase === 'done' || ended;
  const started = useRef(false);
  useEffect(() => {
    if (finished && !started.current) {
      started.current = true;
      finish();
    }
  }, [finished, finish]);

  return { begin, starting, startError, unsaved, flush, saveStatus, retry: finish };
}
