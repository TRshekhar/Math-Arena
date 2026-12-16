'use strict';

const { Server } = require('socket.io');
const { z } = require('zod');
const { env } = require('../config/env');
const { query } = require('../db/pool');
const { AppError } = require('../utils/AppError');
const { normalizeError } = require('../utils/normalizeError');
const { verifyAccessToken, verifyPlayerToken, signResultsToken } = require('../utils/tokens');
const { settingsInput } = require('../modules/contests/settings');
const { duplicateContest } = require('../modules/contests/contests.service');
const { manager } = require('./contestManager');
const { joinLimiter, clientIp } = require('./joinLimiter');
const metrics = require('../metrics');

const id = z.coerce.number().int().positive();
const team = z.union([z.literal(1), z.literal(2)]);
const withContest = (shape = {}) => z.object({ contestId: id, ...shape });

/**
 * Creates the Socket.io server.
 *
 * Organizer: connect with  io(url, { auth: { token: <JWT access token> } })  and use `admin:*` events.
 * Player:    connect without a token and use `player:*` / `answer:submit` (the static /join/<code> page does this).
 *
 * Every client event may pass an ack callback and receives { ok: true, data } or { ok: false, error: { code, message } }.
 */
function initSockets(httpServer) {
  const io = new Server(httpServer, {
    cors: { origin: env.CORS_ORIGIN, credentials: true },
    pingInterval: env.SOCKET_PING_INTERVAL_MS,
    pingTimeout: env.SOCKET_PING_TIMEOUT_MS,
    maxHttpBufferSize: env.SOCKET_MAX_PAYLOAD_BYTES,
  });
  manager.attach(io);

  // A token is optional (players have none), but a wrong one is rejected right away.
  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token) return next();
    try {
      socket.data.user = verifyAccessToken(token);
      return next();
    } catch (err) {
      return next(new Error(err.name === 'TokenExpiredError' ? 'TOKEN_EXPIRED' : 'INVALID_TOKEN'));
    }
  });

  io.on('connection', (socket) => {
    metrics.recordSocket('connection');
    socket.on('disconnect', (reason) => metrics.recordSocket('disconnect', reason));
    registerHandlers(socket);
  });
  return io;
}

function registerHandlers(socket) {
  /** on(event, zodSchema, handler, { admin }) -> validates, runs, and answers through the ack. */
  const on = (event, schema, handler, { admin = false } = {}) => {
    socket.on(event, async (payload, ack) => {
      if (typeof payload === 'function') { ack = payload; payload = undefined; } // emit('event', cb)
      const reply = (res) => {
        if (typeof ack === 'function') ack(res);
        else if (!res.ok) socket.emit('app:error', { event, ...res.error });
      };
      try {
        if (admin && !socket.data.user) throw new AppError(401, 'Organizer login required', 'UNAUTHORIZED');
        const data = schema ? schema.parse(payload ?? {}) : payload;
        const result = await handler(data);
        reply({ ok: true, data: result ?? null });
      } catch (err) {
        const { status, code, message, details } = normalizeError(err);
        if (status >= 500) console.error(`[socket ${event}]`, err);
        metrics.recordError({ source: 'socket', status, code, route: event, message });
        reply({ ok: false, error: { code, message, details } });
      }
    });
  };

  const hostId = () => socket.data.user.id;
  const trackAdmin = (contest) => (socket.data.adminContests ??= new Set()).add(contest.id);

  /** The contest must be open and belong to the logged-in organizer. */
  const owned = (contestId) => {
    const c = manager.getById(contestId);
    if (!c) throw new AppError(404, 'That contest is not open. Open it first with admin:open.', 'NOT_OPEN');
    if (c.hostId !== hostId()) throw new AppError(403, 'This is not your contest', 'FORBIDDEN');
    return c;
  };

  // ======================================================================= ORGANIZER
  // Open a scheduled contest (create it with REST first). Call again for more contests = parallel contests.
  on('admin:open', withContest(), async ({ contestId }) => {
    const c = await manager.open({ contestId, hostId: hostId() });
    trackAdmin(c);
    return c.attachAdmin(socket); // full snapshot: join code, settings, players, pending requests ...
  }, { admin: true });

  // Quick way to start another contest alongside: copy an existing one (same questions) and open it.
  on('admin:duplicate', withContest({
    title: z.string().trim().min(2).max(100).optional(),
    pin: z.string().min(env.PIN_MIN_LENGTH).max(env.PIN_MAX_LENGTH).optional(),
  }), async ({ contestId, title, pin }) => {
    const copy = await duplicateContest(hostId(), contestId, { title, pin });
    const c = await manager.open({ contestId: copy.id, hostId: hostId() });
    trackAdmin(c);
    return { contest: copy, snapshot: c.attachAdmin(socket) };
  }, { admin: true });

  on('admin:myContests', null, async () => ({ contests: manager.listForHost(hostId()) }), { admin: true });
  on('admin:state', withContest(), ({ contestId }) => owned(contestId).snapshotForAdmin(), { admin: true });

  // ---- who can join ----
  on('admin:approve', withContest({ requestId: z.string(), team: team.optional() }),
    ({ contestId, requestId, team: t }) => owned(contestId).approve(requestId, t), { admin: true });

  on('admin:approveAll', withContest(), ({ contestId }) => owned(contestId).approveAll(), { admin: true });

  on('admin:reject', withContest({ requestId: z.string(), reason: z.string().max(200).optional() }),
    ({ contestId, requestId, reason }) => { owned(contestId).reject(requestId, reason); }, { admin: true });

  on('admin:setJoinOpen', withContest({ open: z.boolean() }),
    ({ contestId, open }) => owned(contestId).setJoinOpen(open), { admin: true });

  on('admin:kick', withContest({ participantId: id, reason: z.string().max(200).optional() }),
    ({ contestId, participantId, reason }) => {
      owned(contestId).removeParticipant(participantId, reason ? { reason } : {});
    }, { admin: true });

  on('admin:moveTeam', withContest({ participantId: id, team }), ({ contestId, participantId, team: t }) => {
    const c = owned(contestId);
    if (typeof c.moveParticipant !== 'function') throw new AppError(409, 'Only versus contests have teams', 'BAD_STATE');
    return c.moveParticipant(participantId, t);
  }, { admin: true });

  // ---- running the contest ----
  // Test contests can be started self-paced: { test: { timing: 'total' | 'perQuestion' | 'both', totalSeconds?, questionSeconds? } }
  on('admin:start', withContest({
    test: z.object({
      timing: z.enum(['total', 'perQuestion', 'both']),
      totalSeconds: z.number().int().positive().optional(),
      questionSeconds: z.number().int().positive().optional(),
    }).strict().optional(),
  }), ({ contestId, test }) => owned(contestId).start({ test }), { admin: true });
  on('admin:next', withContest(), ({ contestId }) => owned(contestId).adminNext(), { admin: true });

  // Raised hands (players raise them with hand:raise; the list is also in the admin:open snapshot).
  on('admin:hands', withContest(), ({ contestId }) => {
    const c = owned(contestId);
    return { hands: c.handsList(), raisedCount: c.raisedCount() };
  }, { admin: true });
  on('admin:lowerHand', withContest({ participantId: id }),
    ({ contestId, participantId }) => owned(contestId).lowerHand(participantId, 'admin'), { admin: true });
  on('admin:lowerAllHands', withContest(), ({ contestId }) => owned(contestId).lowerAllHands(), { admin: true });

  // Freeze / continue the contest for everyone (timer, countdown, auto-advance; answers are refused while paused).
  on('admin:pause', withContest(), ({ contestId }) => owned(contestId).pause(), { admin: true });
  on('admin:resume', withContest(), ({ contestId }) => owned(contestId).resume(), { admin: true });

  // Change the time of the running question for everyone: { seconds } or { deltaSeconds }.
  on('admin:setTime', withContest({
    seconds: z.number().int().positive().optional(),
    deltaSeconds: z.number().int().optional(),
  }).refine((d) => (d.seconds === undefined) !== (d.deltaSeconds === undefined), 'send either seconds or deltaSeconds'),
  ({ contestId, seconds, deltaSeconds }) => owned(contestId).setTime({ seconds, deltaSeconds }), { admin: true });

  // Team size / max players / otherTeamCanAnswer / lockTeammates / autoAdvance, before or during the contest.
  on('admin:updateSettings', withContest({ settings: settingsInput }),
    ({ contestId, settings }) => owned(contestId).updateSettings(settings), { admin: true });

  on('admin:getAnswers', withContest({ questionIndex: z.number().int().min(0).optional() }),
    ({ contestId, questionIndex }) => owned(contestId).getAnswers(questionIndex), { admin: true });

  // Close the contest instantly (also works while paused, in the lobby, or mid-question).
  const endNow = async ({ contestId }) => {
    const info = await owned(contestId).end('ended_by_organizer');
    return { resultsUrl: info?.resultsUrl ?? null };
  };
  on('admin:end', withContest(), endNow, { admin: true });
  on('admin:close', withContest(), endNow, { admin: true }); // same as admin:end

  // ======================================================================= PLAYER
  // Step 1: name + PIN. The organizer must still approve; the answer here only says "request sent".
  on('player:join', z.object({
    code: z.string().trim().min(3).max(20),
    name: z.string().max(100),
    pin: z.string().max(100),
    deviceId: z.string().regex(/^[A-Za-z0-9_-]{8,64}$/).optional(), // random id kept in the player's browser, no personal data
  }), async ({ code, name, pin, deviceId }) => {
    try {
      return await joinStep({ code, name, pin, deviceId });
    } catch (err) {
      metrics.recordSocket('join_failed', err.code ?? 'ERROR');
      throw err;
    }
  });

  const joinStep = async ({ code, name, pin, deviceId }) => {
    if (socket.data.participantId) throw new AppError(409, 'You are already in a contest', 'ALREADY_JOINED');
    if (deviceId) socket.data.deviceId = deviceId;
    const ip = clientIp(socket);
    joinLimiter.assertAllowed(ip);

    const c = manager.getByCode(code);
    if (!c) {
      joinLimiter.fail(ip);
      throw new AppError(404, 'Contest not found. Check the code.', 'NOT_FOUND');
    }
    try {
      const res = await c.requestJoin(socket, { name, pin });
      socket.data.pendingContestId = c.id;
      return res; // the player now waits for `join:approved` or `join:rejected`
    } catch (err) {
      if (err.code === 'WRONG_PIN') joinLimiter.fail(ip);
      throw err;
    }
  };

  // Reconnect after a refresh / network drop with the token received in `join:approved`.
  on('player:rejoin', z.object({ token: z.string().min(10) }), async ({ token }) => {
    const { cid, pid } = verifyPlayerToken(token);
    const c = manager.getById(cid);
    if (!c) {
      const { rows } = await query('SELECT status FROM history WHERE contest_id = $1', [cid]);
      if (rows[0]?.status === 'finished') return { ended: true, resultsUrl: `/results/${signResultsToken(cid)}` };
      throw new AppError(404, 'This contest is no longer running', 'NOT_FOUND');
    }
    return { contestId: c.id, state: c.rejoin(socket, pid) };
  });

  const playerContest = () => {
    const c = manager.getById(socket.data.contestId);
    const p = c && c.participants.get(socket.data.participantId);
    if (!c || !p) throw new AppError(403, 'Join a contest first', 'NOT_JOINED');
    return { c, p };
  };

  on('answer:submit', z.object({
    questionIndex: z.number().int().min(0),
    answer: z.union([z.string(), z.number()]),
  }), (data) => {
    const { c, p } = playerContest();
    return c.submitAnswer(p, data);
  });

  // ---- self-paced test (only in contests started with admin:start { test }) ----
  on('test:focus', z.object({ questionIndex: z.number().int().min(0) }).strict(), (data) => {
    const { c, p } = playerContest();
    return c.testFocus(p, data);
  });
  on('test:finish', null, () => { const { c, p } = playerContest(); return c.testFinish(p); });
  on('question:report', z.object({
    questionIndex: z.number().int().min(0),
    reason: z.string().trim().min(1).max(40),
    message: z.string().max(2000).optional(),
  }).strict(), (data) => {
    const { c, p } = playerContest();
    return c.reportQuestion(p, data);
  });

  // Hand raise: an optional short message, shown to the organizer with the player's name.
  on('hand:raise', z.object({ message: z.string().max(1000).optional() }).strict(), (data) => {
    const { c, p } = playerContest();
    return c.raiseHand(p, data);
  });
  on('hand:lower', null, () => { const { c, p } = playerContest(); return c.lowerHand(p.id, 'player'); });

  on('player:state', null, () => { const { c, p } = playerContest(); return c.snapshotFor(p); });
  on('player:leave', null, () => { const { c, p } = playerContest(); c.removeParticipant(p.id, { left: true }); });

  // Lets any client measure its clock offset: offset = serverNow - Date.now().
  on('time:sync', null, () => ({ serverNow: Date.now() }));

  // ======================================================================= DISCONNECT
  socket.on('disconnect', () => {
    for (const cid of socket.data.adminContests ?? []) manager.getById(cid)?.detachAdmin(socket.id);
    if (socket.data.pendingContestId) manager.getById(socket.data.pendingContestId)?.dropPending(socket.id);
    if (socket.data.contestId && socket.data.participantId) {
      manager.getById(socket.data.contestId)?.playerDisconnected(socket.data.participantId, socket.id);
    }
  });
}

module.exports = { initSockets };
