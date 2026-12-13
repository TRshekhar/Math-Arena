import { useCallback, useEffect, useRef, useState } from 'react';
import { acquireOrganiser, call, listen, releaseOrganiser } from '../../services/liveSocket';

// Letters, digits and single spaces between words, 2 to 24 characters. Two players may share a name.
export const NAME_PATTERN = /^(?=.{2,24}$)[A-Za-z0-9]+(?: [A-Za-z0-9]+)*$/;

const bannedKey = (contestId) => `bb_banned:${contestId}`;
function readBanned(contestId) {
  try {
    return new Set(JSON.parse(sessionStorage.getItem(bannedKey(contestId)) || '[]'));
  } catch {
    return new Set();
  }
}
function writeBanned(contestId, set) {
  try {
    sessionStorage.setItem(bannedKey(contestId), JSON.stringify([...set]));
  } catch {
    /* storage unavailable */
  }
}

const upsert = (list, item, key) => (list.some((x) => x[key] === item[key]) ? list.map((x) => (x[key] === item[key] ? { ...x, ...item } : x)) : [...list, item]);

/*
  The lobby of a multi-device contest, from the organiser's side (SOCKETS.md sections 2, 3 and 5).

  contestId  : the contest to open
  teamSize   : players allowed in each team (versus), or maxParticipants for a test contest
  isVersus   : two teams, or one group

  Join requests: with auto-approve on, the PIN is the gate. A request is checked (letters and digits only,
  not banned, team not full) and then approved on the spot. With it off, requests wait in `pending`.
  Ban: the server only knows kick, so a ban keeps the name on a list for this contest on this screen
  and refuses any new request with that name.
*/
export function useLobby({ contestId, teamSize, isVersus }) {
  const [state, setState] = useState({ status: 'connecting', error: '', code: '', joinPath: '', joinOpen: true, started: false });
  const [participants, setParticipants] = useState([]);
  const [pending, setPending] = useState([]);
  const [banned, setBanned] = useState(() => readBanned(contestId));
  const [autoApprove, setAutoApprove] = useState(true);
  const [notice, setNotice] = useState('');

  const socketRef = useRef(null);
  const live = useRef({});
  const pendingRef = useRef([]);
  pendingRef.current = pending;
  live.current = { participants, banned, autoApprove, teamSize, isVersus };

  const teamCount = useCallback((team) => live.current.participants.filter((p) => p.team === team).length, []);
  const isFull = useCallback(
    (team) => (live.current.isVersus ? teamCount(team) >= live.current.teamSize : live.current.participants.length >= live.current.teamSize),
    [teamCount],
  );

  const reject = useCallback(async (requestId, reason = 'rejected') => {
    setPending((list) => list.filter((r) => r.requestId !== requestId));
    try {
      await call(socketRef.current, 'admin:reject', { contestId, requestId, reason });
    } catch {
      /* the request may already be gone */
    }
  }, [contestId]);

  const approve = useCallback(
    async (requestId, team) => {
      const request = { requestId };
      try {
        const participant = await call(socketRef.current, 'admin:approve', { contestId, requestId, ...(team ? { team } : {}) });
        setPending((list) => list.filter((r) => r.requestId !== requestId));
        if (participant?.id !== undefined) setParticipants((list) => upsert(list, participant, 'id'));
        return true;
      } catch (error) {
        if (error.code === 'FULL' || error.code === 'TEAM_FULL') {
          await reject(request.requestId, 'team_full');
          setNotice(`Team ${team || ''} is full. The player was told.`.replace('  ', ' '));
        } else {
          setNotice(error.message);
        }
        return false;
      }
    },
    [contestId, reject],
  );

  // A new join request.
  const onRequest = useCallback(
    (request) => {
      const { banned: banList, autoApprove: auto } = live.current;
      const name = String(request.name || '').trim();
      if (!NAME_PATTERN.test(name)) return reject(request.requestId, 'invalid_name');
      if (banList.has(name.toLowerCase())) return reject(request.requestId, 'banned');

      const team = Number(request.team) === 1 || Number(request.team) === 2 ? Number(request.team) : null;
      if (live.current.isVersus && team && isFull(team)) return reject(request.requestId, 'team_full');
      if (!live.current.isVersus && isFull(0)) return reject(request.requestId, 'team_full');

      if (auto && (team || !live.current.isVersus)) return approve(request.requestId, team || undefined);
      setPending((list) => upsert(list, { requestId: request.requestId, name, team, at: request.at }, 'requestId'));
      return undefined;
    },
    [approve, isFull, reject],
  );

  useEffect(() => {
    if (!contestId) return undefined;
    const socket = acquireOrganiser();
    socketRef.current = socket;

    const load = (snapshot) => {
      setState({ status: 'ready', error: '', code: snapshot.code || '', joinPath: snapshot.joinPath || '', joinOpen: snapshot.joinOpen !== false, started: Boolean(snapshot.question || snapshot.countdown || snapshot.result || snapshot.paused || snapshot.ended || snapshot.started || snapshot.startedAt || ['countdown', 'question', 'review', 'ended', 'live', 'running', 'started'].includes(String(snapshot.phase || snapshot.status || '').toLowerCase())) });
      setParticipants(snapshot.participants || []);
      setPending((snapshot.pending || []).map((r) => ({ requestId: r.requestId ?? r.id, name: r.name, team: r.team ?? null, at: r.at })));
    };

    // Open the contest. If it is already open (a reload, or a second tab), read its state instead.
    const sync = async () => {
      try {
        load(await call(socket, 'admin:open', { contestId }));
      } catch (openError) {
        try {
          load(await call(socket, 'admin:state', { contestId }));
        } catch {
          setState((s) => ({ ...s, status: 'error', error: openError.message }));
        }
      }
    };
    const gone = ({ participantId }) => setParticipants((list) => list.filter((p) => p.id !== participantId));
    const stop = listen(socket, {
      connect: sync,
      connect_error: (error) => {
        if (error?.message !== 'TOKEN_EXPIRED') setState((s) => ({ ...s, status: s.status === 'ready' ? 'ready' : 'error', error: error?.message || 'Could not connect.' }));
      },
      disconnect: () => setState((s) => ({ ...s, status: s.status === 'ready' ? 'offline' : s.status })),
      'join:request': onRequest,
      'join:request:withdrawn': ({ requestId }) => setPending((list) => list.filter((r) => r.requestId !== requestId)),
      'participant:joined': ({ participant }) => participant && setParticipants((list) => upsert(list, participant, 'id')),
      'participant:state': ({ participant }) => participant && setParticipants((list) => upsert(list, participant, 'id')),
      'participant:kicked': gone,
      'participant:left': gone,
      'join:state': ({ joinOpen }) => setState((s) => ({ ...s, joinOpen })),
    });
    if (socket.connected) sync(); // the connection may already be open (coming back from the live screen)

    return () => {
      stop();
      releaseOrganiser();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contestId]);

  const kick = useCallback(
    async (participant, reason = 'removed') => {
      try {
        await call(socketRef.current, 'admin:kick', { contestId, participantId: participant.id, reason });
        setParticipants((list) => list.filter((p) => p.id !== participant.id));
      } catch (error) {
        setNotice(error.message);
      }
    },
    [contestId],
  );

  const ban = useCallback(
    async (participant) => {
      const next = new Set(live.current.banned).add(String(participant.name).toLowerCase());
      writeBanned(contestId, next);
      setBanned(next);
      await kick(participant, 'banned');
    },
    [contestId, kick],
  );

  const unban = useCallback(
    (name) => {
      const next = new Set(live.current.banned);
      next.delete(name);
      writeBanned(contestId, next);
      setBanned(next);
    },
    [contestId],
  );

  const setJoinOpen = useCallback(
    async (open) => {
      try {
        const reply = await call(socketRef.current, 'admin:setJoinOpen', { contestId, open });
        setState((s) => ({ ...s, joinOpen: reply?.joinOpen ?? open }));
      } catch (error) {
        setNotice(error.message);
      }
    },
    [contestId],
  );

  // Changes the PIN while players are joining. Needs `pin` among the settings the server accepts.
  const changePin = useCallback(
    async (pin) => {
      await call(socketRef.current, 'admin:updateSettings', { contestId, settings: { pin } });
    },
    [contestId],
  );

  // Moves a player to the other team (versus only).
  const move = useCallback(
    async (participant, team) => {
      if (live.current.participants.filter((p) => p.team === team).length >= live.current.teamSize) {
        setNotice(`Team ${team} is full.`);
        return;
      }
      try {
        await call(socketRef.current, 'admin:moveTeam', { contestId, participantId: participant.id, team });
        setParticipants((list) => list.map((p) => (p.id === participant.id ? { ...p, team } : p)));
      } catch (error) {
        setNotice(error.message);
      }
    },
    [contestId],
  );

  // Lets in everyone waiting for one team (or for the single group when team is 0), as far as there is room.
  const approveTeam = useCallback(
    async (team) => {
      const waiting = pendingRef.current.filter((r) => (team ? r.team === team : true));
      for (const request of waiting) {
        // eslint-disable-next-line no-await-in-loop
        await approve(request.requestId, team || request.team || undefined);
      }
    },
    [approve],
  );

  // Starts the contest. The live screen takes over from here.
  const start = useCallback(async () => {
    await call(socketRef.current, 'admin:start', { contestId });
  }, [contestId]);

  return {
    ...state,
    start,
    participants,
    pending,
    banned: [...banned],
    autoApprove,
    setAutoApprove,
    notice,
    clearNotice: () => setNotice(''),
    teamCount,
    isFull,
    approve,
    approveTeam,
    changePin,
    move,
    reject,
    kick,
    ban,
    unban,
    setJoinOpen,
  };
}
