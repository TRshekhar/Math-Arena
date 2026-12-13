import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { contest } from '../../content/contest.js';
import { acquireOrganiser, call, listen, releaseOrganiser } from '../../services/liveSocket';
import { initialLive, liveReducer } from './liveReducer';

/*
  The organiser's live screen, over the shared socket (SOCKETS.md sections 3 and 5).
  Everything on screen comes from server events; the buttons send events and wait for the reply.
*/
export function useLiveContest(contestId) {
  const [state, dispatch] = useReducer(liveReducer, initialLive);
  const [notice, setNotice] = useState('');
  const socketRef = useRef(null);

  useEffect(() => {
    if (!contestId) return undefined;
    const socket = acquireOrganiser();
    socketRef.current = socket;

    // The full picture. Used on connect, so a reload or a lost connection picks up where the contest is.
    // admin:open comes first: it is what attaches this connection to the contest's organiser room, so the
    // live events (time changes, answers, raised hands) reach this screen. admin:state is the fallback
    // for a contest that is already open.
    const sync = async () => {
      const take = (snapshot) => {
        console.debug('[brainblitz] contest snapshot', snapshot);
        dispatch({ type: 'snapshot', payload: snapshot });
      };
      try {
        take(await call(socket, 'admin:open', { contestId }));
      } catch (openError) {
        console.debug('[brainblitz] admin:open refused:', openError.code, openError.message);
        try {
          take(await call(socket, 'admin:state', { contestId }));
        } catch {
          dispatch({ type: 'status', status: 'error', error: openError.message });
        }
      }
    };

    // Shows every event this screen receives in the browser console (filter on "brainblitz").
    const trace = (event, payload) => console.debug('[brainblitz] event', event, payload);
    socket.onAny(trace);

    const stop = listen(socket, {
      connect: sync,
      disconnect: () => dispatch({ type: 'status', status: 'offline' }),
      'participants:list': (payload) => dispatch({ type: 'participants', payload }),
      'participant:joined': (payload) => dispatch({ type: 'participant:add', payload }),
      'participant:state': (payload) => dispatch({ type: 'participant:add', payload }),
      'participant:kicked': (payload) => dispatch({ type: 'participant:remove', payload }),
      'participant:left': (payload) => dispatch({ type: 'participant:remove', payload }),
      'contest:started': (payload) => dispatch({ type: 'started', payload }),
      'question:countdown': (payload) => dispatch({ type: 'countdown', payload }),
      'question:show': (payload) => dispatch({ type: 'question', payload }),
      'question:time': (payload) => dispatch({ type: 'time', payload }),
      'answer:live': (payload) => dispatch({ type: 'answer', payload }),
      'question:result': (payload) => dispatch({ type: 'result', payload }),
      'contest:paused': (payload) => dispatch({ type: 'paused', payload: { ...payload, paused: true } }),
      'contest:resumed': (payload) => dispatch({ type: 'paused', payload: { ...payload, paused: false } }),
      'hand:raised': (payload) => dispatch({ type: 'hand:event', payload: { ...payload, raised: true } }),
      'hand:lowered': (payload) => dispatch({ type: 'hand:event', payload: { ...payload, raised: false } }),
      'test:state': (payload) => dispatch({ type: 'test:state', payload }),
      'test:time': (payload) => dispatch({ type: 'test:time', payload }),
      'participant:progress': (payload) => dispatch({ type: 'progress', payload }),
      'question:reported': (payload) => dispatch({ type: 'report', payload }),
      'contest:ended': (payload) => dispatch({ type: 'ended', payload }),
    });
    if (socket.connected) sync();

    return () => {
      socket.offAny(trace);
      stop();
      releaseOrganiser();
    };
  }, [contestId]);

  const send = useCallback(
    async (event, payload = {}, newFeature = false) => {
      try {
        return await call(socketRef.current, event, { contestId, ...payload });
      } catch (error) {
        // An event the server does not know never answers; say so plainly instead of "did not answer".
        setNotice(newFeature && error.code === 'TIMEOUT' ? contest.live.pauseUnsupported : error.message);
        return null;
      }
    },
    [contestId],
  );

  const actions = {
    // The reply carries the new timing; use it so this screen moves at once even if the broadcast is missed.
    // target 'question' changes the per-question time of a test that uses both timers (the plain call moves the whole-test clock).
    addTime: async (deltaSeconds, target) => {
      const before = state.test;
      let data;
      if (target) {
        // Asked for the per-question time: report problems on the clock itself, not in the screen-wide notice.
        try {
          data = await call(socketRef.current, 'admin:setTime', { contestId, deltaSeconds, target });
        } catch (error) {
          const refused = ['VALIDATION', 'BAD_REQUEST', 'TIMEOUT'].includes(error.code);
          throw Object.assign(new Error(error.message), { code: refused ? 'TARGET_UNSUPPORTED' : error.code });
        }
      } else {
        data = await send('admin:setTime', { deltaSeconds });
      }
      // SOCKETS.md section 12: the ack carries the new timing (its own `timing` field can be the mode name, so check for an object).
      const timing = (data && typeof data.timing === 'object' ? data.timing : data?.test) || data || {};
      if (target === 'question' && before && timing?.questionSeconds === before.questionSeconds) {
        // The server ignored the target and moved the whole-test clock instead: put that back and say so.
        if (deltaSeconds) await send('admin:setTime', { deltaSeconds: -deltaSeconds }).catch(() => null);
        const error = new Error('Per-question time is not supported by your server yet.');
        error.code = 'TARGET_UNSUPPORTED';
        throw error;
      }
      if (timing?.totalEndsAt || timing?.questionSeconds) dispatch({ type: 'test:time', payload: timing });
      else if (timing?.endsAt) dispatch({ type: 'time', payload: { ...timing, index: timing.index ?? timing.questionIndex } });
    },
    next: () => send('admin:next'),
    kick: (participantId) => send('admin:kick', { participantId, reason: 'removed' }),
    // Pause and resume (SOCKETS.md): the server freezes the timers and the events tell every screen.
    pause: async () => {
      const resuming = state.paused;
      try {
        const data = await call(socketRef.current, resuming ? 'admin:resume' : 'admin:pause', { contestId });
        dispatch({ type: 'paused', payload: { ...data, paused: !resuming } });
      } catch (error) {
        if (error.code === 'ALREADY_PAUSED') dispatch({ type: 'paused', payload: { paused: true } });
        else if (error.code === 'NOT_PAUSED') dispatch({ type: 'paused', payload: { paused: false } });
        else setNotice(error.code === 'BAD_STATE' ? contest.live.pauseBadState : error.message);
      }
    },
    superOver: () => send('admin:superOver'),
    // The saved answers of one question (used by the test leaderboard); failures are the caller's to handle.
    answersOf: (questionIndex) => call(socketRef.current, 'admin:getAnswers', { contestId, questionIndex }),
    // Starts the battle from the welcome page; the server then sends contest:started and the countdown.
    start: async (test) => {
      try {
        await call(socketRef.current, 'admin:start', test ? { contestId, test } : { contestId });
        return true;
      } catch (error) {
        setNotice(error.message);
        return false;
      }
    },

    // Closes the contest at once, also while paused or mid-question. contest:ended follows from the server.
    end: async () => {
      try {
        const data = await call(socketRef.current, 'admin:end', { contestId });
        dispatch({ type: 'ended', payload: { reason: 'ended_by_organizer', resultsUrl: data?.resultsUrl || null } });
      } catch (error) {
        setNotice(error.message);
      }
    },
    // The organiser puts one hand down (or all). The server answers with the entry and broadcasts hand:lowered.
    lowerHand: async (participantId) => {
      try {
        const data = await call(socketRef.current, 'admin:lowerHand', { contestId, participantId });
        if (data?.hand) dispatch({ type: 'hand:event', payload: { hand: data.hand, raised: false } });
      } catch (error) {
        if (error.code !== 'NOT_RAISED') setNotice(error.message);
      }
    },
    lowerAllHands: async () => {
      try {
        await call(socketRef.current, 'admin:lowerAllHands', { contestId });
        const data = await call(socketRef.current, 'admin:hands', { contestId });
        dispatch({ type: 'hands:set', payload: { hands: data?.hands } });
      } catch (error) {
        setNotice(error.message);
      }
    },
    dropBubble: (id) => dispatch({ type: 'bubble:remove', id }),
  };

  return { state, notice, clearNotice: () => setNotice(''), actions };
}
