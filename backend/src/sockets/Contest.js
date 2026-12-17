'use strict';

const { env } = require('../config/env');
const { query, contestMonth } = require('../db/pool');
const { AppError } = require('../utils/AppError');
const { verifyPassword } = require('../utils/password');
const { signPlayerToken, signResultsToken } = require('../utils/tokens');
const { buildResults } = require('../modules/results/results.service');
const { normalizeSettings, capacityOf } = require('../modules/contests/settings');
const { Participant } = require('./Participant');
const { normalizeAnswer, judge, pointsFor } = require('./scoring');
const metrics = require('../metrics');

// How a contest ended (the reason strings used in this file) -> history.end_reason
const END_REASONS = {
  completed: 'completed', time_up: 'completed', all_finished: 'completed',
  ended_by_organizer: 'ended_by_organiser',
  organizer_left: 'abandoned',
};
const endReasonOf = (reason) => END_REASONS[reason] ?? 'auto_ended';

const now = () => Date.now();
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

/**
 * One live contest held in memory. Subclasses (VersusContest, TestContest) override the
 * "hooks" at the bottom: team handling, answer locking, start rules and the winner.
 *
 * status: lobby -> live -> ended
 * phase : lobby -> countdown -> question -> review -> countdown -> ... -> ended
 *
 * Socket.io rooms:  c:<id> (everyone) | c:<id>:admin | c:<id>:players | c:<id>:team:<n>
 * All times sent to clients are epoch milliseconds plus `serverNow`, so every device can
 * correct its own clock (offset = serverNow - Date.now()) and show the same timer.
 */
class Contest {
  /**
   * @param {object} opts
   * @param {import('socket.io').Server} opts.io
   * @param {object} opts.row        history row (contest_id, user_id, title, contest_type, join_code, join_pin_hash, settings)
   * @param {Array}  opts.questions  [{ id, position, type, text, options, correct, difficulty, category, limitSeconds }]
   * @param {Function} [opts.onClosed] called when the contest is removed from memory
   */
  constructor({ io, row, questions, onClosed }) {
    this.io = io;
    this.id = row.contest_id;
    this.hostId = row.user_id;
    this.type = row.contest_type;
    this.title = row.title;
    this.code = row.join_code;
    this.pinHash = row.join_pin_hash;
    this.settings = normalizeSettings(this.type, row.settings);
    this.questions = questions;
    this.onClosed = onClosed;

    this.status = 'lobby';
    this.phase = 'lobby';
    this.joinOpen = true;

    this.participants = new Map(); // participantId -> Participant
    this.pending = new Map();      // requestId -> { id, name, socketId, at }
    this.requestSeq = 0;
    this.adminSockets = new Set();

    this.qIndex = -1;
    this.q = null;                 // runtime state of the current question
    this.countdown = null;
    this.lastResult = null;
    this.endedInfo = null;
    this.monthKey = null;          // history_answers partition key, set when the contest starts

    this.timer = null;
    this.abandonTimer = null;
    this.paused = null;            // null, or { at, phase, remainingMs } while the organizer has paused the contest
    this.pauseTimer = null;
    this.test = null;              // self-paced test settings (see selfPaced.js), null in a normal contest
    this.reports = [];             // "Report question" entries of a self-paced test
    this.peak = 0;                 // most players in the contest at the same time
    this.hands = new Map();        // participantId -> { id, participantId, name, team, message, state, raisedAt, loweredAt, loweredBy }
    this.handSeq = 0;
    this.advanceAt = null;         // when the auto-advance after a result fires (so a pause can keep the remaining time)
    this.mutex = Promise.resolve();
    this.dbChain = Promise.resolve();
  }

  // ------------------------------------------------------------------ plumbing
  get room() { return `c:${this.id}`; }
  get adminRoom() { return `c:${this.id}:admin`; }
  get playersRoom() { return `c:${this.id}:players`; }
  teamRoom(team) { return `c:${this.id}:team:${team}`; }
  get capacity() { return capacityOf(this.type, this.settings); }

  toAdmin(event, payload = {}) { this.io.to(this.adminRoom).emit(event, { contestId: this.id, ...payload }); }
  toAll(event, payload = {}) { this.io.to(this.room).emit(event, { contestId: this.id, ...payload }); }
  toPlayers(event, payload = {}) { this.io.to(this.playersRoom).emit(event, { contestId: this.id, ...payload }); }
  toPlayer(p, event, payload = {}) { if (p.socketId) this.io.to(p.socketId).emit(event, { contestId: this.id, ...payload }); }

  /** Runs async changes one after another (approve / start / settings) so they never interleave. */
  exclusive(fn) {
    const run = this.mutex.then(() => fn());
    this.mutex = run.catch(() => {});
    return run;
  }

  /** Database writes are queued so they happen in order; a failing write never stops the contest. */
  queueDb(fn) {
    this.dbChain = this.dbChain.then(fn).catch((err) => console.error(`[contest ${this.id}] db error: ${err.message}`));
  }

  clearTimer() {
    clearTimeout(this.timer);
    this.timer = null;
  }

  safeEnd(reason) {
    return this.end(reason).catch((err) => console.error(`[contest ${this.id}] end failed: ${err.message}`));
  }

  activeParticipants() { return [...this.participants.values()].filter((p) => !p.kicked); }
  activeCount() { return this.activeParticipants().length; }

  /** Ranked list: score, then more correct answers, then faster total time on correct answers. */
  leaderboard() {
    return this.activeParticipants()
      .sort((a, b) =>
        b.score - a.score ||
        b.correctCount - a.correctCount ||
        a.totalCorrectMs - b.totalCorrectMs ||
        a.name.localeCompare(b.name))
      .map((p, i) => ({ rank: i + 1, id: p.id, name: p.name, team: p.team, score: p.score, avatar: p.avatar }));
  }

  // ------------------------------------------------------------------ organizer
  attachAdmin(socket) {
    this.adminSockets.add(socket.id);
    socket.join([this.room, this.adminRoom]);
    clearTimeout(this.abandonTimer);
    this.abandonTimer = null;
    return this.snapshotForAdmin();
  }

  /** If the organizer stays offline for ADMIN_ABANDON_MINUTES the contest is ended automatically. */
  detachAdmin(socketId) {
    this.adminSockets.delete(socketId);
    if (this.status !== 'ended' && this.adminSockets.size === 0 && !this.abandonTimer) {
      this.abandonTimer = setTimeout(() => this.safeEnd('organizer_left'), env.ADMIN_ABANDON_MINUTES * 60_000);
      this.abandonTimer.unref?.();
    }
  }

  // ------------------------------------------------------------------ joining
  /** Step 1: a player sent name + PIN. Nothing is created yet; the organizer must approve. */
  async requestJoin(socket, { name, pin }) {
    if (this.status === 'ended') throw new AppError(410, 'This contest has ended', 'ENDED');
    if (!this.joinOpen) throw new AppError(403, 'The organizer has closed joining', 'JOIN_CLOSED');
    if (!(await verifyPassword(String(pin ?? ''), this.pinHash))) throw new AppError(401, 'Wrong PIN', 'WRONG_PIN');

    const clean = String(name ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim();
    if (clean.length < env.PARTICIPANT_NAME_MIN || clean.length > env.PARTICIPANT_NAME_MAX) {
      throw new AppError(400, `Name must be ${env.PARTICIPANT_NAME_MIN}-${env.PARTICIPANT_NAME_MAX} characters`, 'VALIDATION');
    }
    const lower = clean.toLowerCase();
    const taken = this.activeParticipants().some((p) => p.name.toLowerCase() === lower)
      || [...this.pending.values()].some((r) => r.name.toLowerCase() === lower);
    if (taken) throw new AppError(409, 'That name is already taken in this contest', 'NAME_TAKEN');
    if ([...this.pending.values()].some((r) => r.socketId === socket.id)) {
      throw new AppError(409, 'Your request is already waiting for approval', 'ALREADY_PENDING');
    }
    if (this.pending.size >= env.MAX_PENDING_REQUESTS) throw new AppError(429, 'Too many waiting requests', 'BUSY');
    if (this.activeCount() >= this.capacity) throw new AppError(409, 'This contest is full', 'FULL');

    metrics.recordSocket('join_request');
    this.requestSeq += 1;
    const request = { id: `r${this.requestSeq}`, name: clean, socketId: socket.id, at: now() };
    this.pending.set(request.id, request);
    this.toAdmin('join:request', { requestId: request.id, name: clean, at: request.at, pendingCount: this.pending.size });
    return { requestId: request.id, status: 'pending', contest: this.publicInfo() };
  }

  /** The waiting player closed the page. */
  dropPending(socketId) {
    for (const r of this.pending.values()) {
      if (r.socketId === socketId) {
        this.pending.delete(r.id);
        this.toAdmin('join:request:withdrawn', { requestId: r.id, pendingCount: this.pending.size });
      }
    }
  }

  reject(requestId, reason = 'The organizer did not accept your request') {
    const r = this.pending.get(requestId);
    if (!r) throw new AppError(404, 'Join request not found', 'NOT_FOUND');
    this.pending.delete(requestId);
    metrics.recordSocket('join_rejected');
    this.io.to(r.socketId).emit('join:rejected', { reason });
    this.toAdmin('join:request:withdrawn', { requestId, pendingCount: this.pending.size });
  }

  /** Step 2: the organizer lets the player in (and, in versus mode, picks or auto-picks the team). */
  approve(requestId, requestedTeam) {
    return this.exclusive(async () => {
      const r = this.pending.get(requestId);
      if (!r) throw new AppError(404, 'Join request not found', 'NOT_FOUND');
      if (this.status === 'ended') throw new AppError(410, 'This contest has ended', 'ENDED');
      if (this.activeCount() >= this.capacity) throw new AppError(409, 'This contest is full', 'FULL');
      const team = this.pickTeam(requestedTeam);

      const sock = this.io.sockets.sockets.get(r.socketId);
      if (!sock || !sock.connected) {
        this.pending.delete(requestId);
        this.toAdmin('join:request:withdrawn', { requestId, pendingCount: this.pending.size });
        throw new AppError(410, 'That player already left', 'GONE');
      }

      const { rows } = await query(
        'INSERT INTO history_participants (contest_id, display_name, team, device_id) VALUES ($1, $2, $3, $4) RETURNING participant_id',
        [this.id, r.name, team, sock.data.deviceId ?? null],
      );
      this.pending.delete(requestId);

      const p = new Participant({ id: rows[0].participant_id, name: r.name, team });
      p.socketId = sock.id;
      p.connected = true;
      this.participants.set(p.id, p);
      this.peak = Math.max(this.peak, this.activeCount());
      metrics.recordSocket('join_approved');
      this.bind(sock, p);

      sock.emit('join:approved', {
        contestId: this.id,
        token: signPlayerToken({ cid: this.id, pid: p.id }), // lets the player reconnect
        state: this.snapshotFor(p),
      });
      this.toAdmin('participant:joined', {
        participant: this.adminView(p),
        count: this.activeCount(),
        pendingCount: this.pending.size,
      });
      return this.adminView(p);
    });
  }

  approveAll() {
    const ids = [...this.pending.keys()];
    return (async () => {
      const approved = [];
      const failed = [];
      for (const id of ids) {
        try { approved.push((await this.approve(id)).id); } catch (err) { failed.push({ requestId: id, reason: err.message }); }
      }
      return { approved, failed };
    })();
  }

  bind(socket, p) {
    const rooms = [this.room, this.playersRoom];
    if (p.team) rooms.push(this.teamRoom(p.team));
    socket.join(rooms);
    socket.data.role = 'player';
    socket.data.contestId = this.id;
    socket.data.participantId = p.id;
  }

  unbind(socket) {
    if (!socket) return;
    socket.leave(this.room);
    socket.leave(this.playersRoom);
    socket.leave(this.teamRoom(1));
    socket.leave(this.teamRoom(2));
    socket.data.contestId = null;
    socket.data.participantId = null;
  }

  /** Kick (by the organizer) or leave (by the player). The player's earlier answers stay in the database. */
  removeParticipant(participantId, { left = false, reason = 'removed_by_organizer' } = {}) {
    const p = this.participants.get(participantId);
    if (!p || p.kicked) throw new AppError(404, 'Participant not found', 'NOT_FOUND');
    p.kicked = true;
    p.connected = false;
    this.clearParticipantTimer(p);
    if (this.hands.get(participantId)?.state === 'raised') this.lowerHand(participantId, 'removed');

    const sock = p.socketId ? this.io.sockets.sockets.get(p.socketId) : null;
    if (sock && !left) sock.emit('kicked', { contestId: this.id, reason });
    this.unbind(sock);
    p.socketId = null;

    this.queueDb(() => query(
      "UPDATE history_participants SET kicked_at = now(), status = $2 WHERE participant_id = $1",
      [participantId, left ? 'left' : 'kicked'],
    ));
    this.toAdmin(left ? 'participant:left' : 'participant:kicked', {
      participantId,
      name: p.name,
      count: this.activeCount(),
    });
    this.checkEarlyClose();
  }

  playerDisconnected(participantId, socketId) {
    const p = this.participants.get(participantId);
    if (!p || p.socketId !== socketId) return; // a newer connection already replaced this one
    p.connected = false;
    p.socketId = null;
    this.pushState(p);
    this.checkEarlyClose();
  }

  /** A known player (valid player token) is back on a new socket. */
  rejoin(socket, participantId) {
    const p = this.participants.get(participantId);
    if (!p) throw new AppError(404, 'You are not part of this contest', 'NOT_FOUND');
    if (p.kicked) throw new AppError(403, 'You were removed from this contest', 'KICKED');

    if (p.socketId && p.socketId !== socket.id) {
      const old = this.io.sockets.sockets.get(p.socketId);
      if (old) { old.emit('replaced', { contestId: this.id }); this.unbind(old); } // newest tab wins
    }
    p.socketId = socket.id;
    p.connected = true;
    this.bind(socket, p);
    this.pushState(p);
    return this.snapshotFor(p);
  }

  // ------------------------------------------------------------------ flow
  start({ test } = {}) {
    return this.exclusive(async () => {
      if (this.status !== 'lobby') throw new AppError(409, 'The contest has already started', 'BAD_STATE');
      this.validateStart();
      const testCfg = test ? this.parseTestOptions(test) : null; // self-paced test timer settings
      // started_at is reset here: history_answers is partitioned by the month the contest STARTS.
      const { rows } = await query(
        "UPDATE history SET status = 'live', started_at = now() WHERE contest_id = $1 AND status = 'scheduled' RETURNING started_at",
        [this.id],
      );
      if (!rows.length) throw new AppError(409, 'This contest is no longer scheduled', 'BAD_STATE');
      this.monthKey = contestMonth(rows[0].started_at);
      this.status = 'live';
      this.toAll('contest:started', { startedAt: now(), totalQuestions: this.questions.length });
      if (testCfg) this.beginSelfPaced(testCfg);
      else this.beginCountdown();
      return { started: true };
    });
  }

  /** "3, 2, 1": clients animate from `startsAt`; the server shows the question when it is over. */
  beginCountdown() {
    this.clearTimer();
    this.qIndex += 1;
    this.q = null;
    this.phase = 'countdown';
    const ms = env.COUNTDOWN_SECONDS * 1000;
    this.countdown = {
      index: this.qIndex,
      number: this.qIndex + 1,
      total: this.questions.length,
      seconds: env.COUNTDOWN_SECONDS,
      startsAt: now() + ms,
      serverNow: now(),
    };
    this.toAll('question:countdown', this.countdown);
    this.timer = setTimeout(() => this.showQuestion(), ms);
  }

  showQuestion() {
    if (this.phase !== 'countdown') return;
    const question = this.questions[this.qIndex];
    const limitMs = question.limitSeconds * 1000;
    const startedAt = now();
    this.q = {
      index: this.qIndex,
      question,
      startedAt,
      endsAt: startedAt + limitMs,
      limitMs,
      answers: new Map(), // participantId -> answer record
      locks: new Map(),   // participantId -> reason (locked out of this question)
    };
    this.phase = 'question';
    this.lastResult = null;
    this.countdown = null;

    this.toAdmin('question:show', this.questionPayload(true));
    this.toPlayers('question:show', this.questionPayload(false));
    this.toAdmin('participants:list', { participants: this.activeParticipants().map((p) => this.adminView(p)) });
    this.armQuestionTimer();
  }

  armQuestionTimer() {
    this.clearTimer();
    const wait = Math.max(0, this.q.endsAt + env.ANSWER_GRACE_MS - now());
    this.timer = setTimeout(() => this.closeQuestion('timeout'), wait);
  }

  /** A player submitted an answer. Returns what is sent back to that player. */
  submitAnswer(p, { questionIndex, answer }) {
    if (p.kicked) throw new AppError(403, 'You were removed from this contest', 'KICKED');
    if (this.paused) throw new AppError(409, 'The contest is paused', 'PAUSED');
    if (this.test) return this.submitTestAnswer(p, { questionIndex, answer });
    const q = this.q;
    if (this.phase !== 'question' || !q) throw new AppError(409, 'No question is running', 'NO_QUESTION');
    if (questionIndex !== q.index) throw new AppError(409, 'That question is already over', 'STALE');
    const t = now();
    if (t > q.endsAt + env.ANSWER_GRACE_MS) throw new AppError(409, "Time's up", 'TIME_UP');
    if (q.answers.has(p.id)) throw new AppError(409, 'You already answered', 'ALREADY_ANSWERED');
    if (q.locks.has(p.id)) throw new AppError(409, 'Your answer is locked for this question', 'LOCKED');

    const Q = q.question;
    const value = normalizeAnswer(Q.type, answer);
    const correct = judge(Q, value);
    const timeMs = clamp(t - q.startedAt, 0, q.limitMs);
    const points = pointsFor(correct, timeMs, q.limitMs);

    const record = { answer: value, answeredAt: t, timeMs, correct, points };
    q.answers.set(p.id, record);
    p.answers.set(q.index, record);
    p.score += points;
    if (correct) {
      p.correctCount += 1;
      p.totalCorrectMs += timeMs;
    }

    // Organizer sees every answer live; the player only learns correctness at the result.
    this.toAdmin('answer:live', {
      questionIndex: q.index, participantId: p.id, name: p.name, team: p.team,
      answer: value, correct, timeMs, points,
    });
    this.pushState(p);

    for (const target of this.applyLocks(p)) {
      this.toPlayer(target, 'answer:locked', { questionIndex: q.index, reason: q.locks.get(target.id) });
      this.pushState(target);
    }
    this.checkEarlyClose();
    return { accepted: true, questionIndex: q.index };
  }

  /** Everyone who can still answer has answered or is locked -> do not wait for the timer. */
  checkEarlyClose() {
    if (this.test) { this.checkAllFinished(); return; }
    if (this.paused || this.phase !== 'question' || !this.q) return;
    const eligible = this.activeParticipants().filter((p) => p.connected);
    if (!eligible.length) return;
    if (eligible.every((p) => this.q.answers.has(p.id) || this.q.locks.has(p.id))) this.closeQuestion('all_answered');
  }

  closeQuestion(reason) {
    if (this.phase !== 'question') return;
    this.phase = 'review';
    this.clearTimer();
    const q = this.q;

    // Unanswered players get an explicit "no answer" record (stored as a time-out row).
    const rows = this.activeParticipants().map((p) => {
      if (!p.answers.has(q.index)) {
        p.answers.set(q.index, { answer: null, answeredAt: null, timeMs: null, correct: false, points: 0 });
      }
      return { p, a: p.answers.get(q.index) };
    });

    this.lastResult = this.buildResult(q);
    this.toAdmin('question:result', this.adminResult());
    for (const p of this.activeParticipants()) this.toPlayer(p, 'question:result', this.resultFor(p));

    this.queueDb(() => this.flushAnswers(q, rows));
    this.scheduleAfterReview();
  }

  /** Automatic mode: next question after RESULT_PAUSE_SECONDS. Manual mode: wait for the organizer. */
  scheduleAfterReview(ms = env.RESULT_PAUSE_SECONDS * 1000) {
    this.clearTimer();
    this.advanceAt = null;
    if (this.settings.autoAdvance) {
      this.advanceAt = now() + ms;
      this.timer = setTimeout(() => this.advance(), ms);
    }
  }

  advance() {
    if (this.phase !== 'review') return;
    this.clearTimer();
    if (this.qIndex >= this.questions.length - 1) this.safeEnd('completed');
    else this.beginCountdown();
  }

  /** Organizer pressed "next": ends a running question early, or moves on from the result screen. */
  adminNext() {
    this.assertNotPaused();
    if (this.test) throw new AppError(409, 'A self-paced test has no next question', 'BAD_STATE');
    if (this.phase === 'question') { this.closeQuestion('skipped'); return { phase: this.phase }; }
    if (this.phase === 'review') { this.advance(); return { phase: this.phase }; }
    throw new AppError(409, 'Nothing to advance right now', 'BAD_STATE');
  }

  /**
   * Change the time of the running question for everyone.
   * { seconds }       -> new total time for this question
   * { deltaSeconds }  -> add (positive) or remove (negative) seconds
   */
  setTime({ seconds, deltaSeconds }) {
    this.assertNotPaused();
    if (this.test) return this.setTestTime({ seconds, deltaSeconds });
    if (this.phase !== 'question' || !this.q) throw new AppError(409, 'No question is running', 'NO_QUESTION');
    const q = this.q;
    const target = seconds !== undefined ? seconds : Math.round(q.limitMs / 1000) + deltaSeconds;
    const limit = clamp(target, env.QUESTION_TIME_MIN_SECONDS, env.QUESTION_TIME_MAX_SECONDS);

    q.limitMs = limit * 1000;
    q.endsAt = q.startedAt + q.limitMs;
    const questionId = q.question.id;

    // Record it in history_questions. New default = LEAST(old default, limit); the rest becomes "extended".
    this.queueDb(() => query(
      `UPDATE history_questions
          SET default_time_seconds = LEAST(default_time_seconds, $3),
              extended_seconds = $3 - LEAST(default_time_seconds, $3),
              extension_count = extension_count + 1,
              last_extended_at = now()
        WHERE contest_id = $1 AND question_id = $2`,
      [this.id, questionId, limit],
    ));

    if (q.endsAt <= now()) { // shortened below the time that already passed
      this.closeQuestion('time_changed');
      return { limitSeconds: limit, closed: true };
    }
    this.armQuestionTimer();
    this.toAll('question:time', { index: q.index, endsAt: q.endsAt, limitSeconds: limit, serverNow: now() });
    return { limitSeconds: limit, endsAt: q.endsAt };
  }

  updateSettings(patch) {
    return this.exclusive(async () => {
      if (this.status === 'ended') throw new AppError(410, 'This contest has ended', 'ENDED');
      const next = normalizeSettings(this.type, { ...this.settings, ...patch });
      this.validateCapacity(next);
      this.settings = next;
      this.queueDb(() => query(
        'UPDATE history SET settings = $2::jsonb, num_participants = $3 WHERE contest_id = $1',
        [this.id, JSON.stringify(next), capacityOf(this.type, next)],
      ));
      this.toAdmin('settings:updated', { settings: next, capacity: this.capacity });
      if (this.phase === 'review') {
        if (next.autoAdvance) { if (!this.timer) this.scheduleAfterReview(); } else this.clearTimer();
      }
      return { settings: next, capacity: this.capacity };
    });
  }

  setJoinOpen(open) {
    this.joinOpen = Boolean(open);
    this.toAdmin('join:state', { joinOpen: this.joinOpen });
    return { joinOpen: this.joinOpen };
  }

  /** Organizer looks up what contestants answered (works while the question is still running). */
  getAnswers(questionIndex) {
    const index = questionIndex ?? (this.test ? 0 : this.phase === 'question' || this.phase === 'review' ? this.qIndex : null);
    if (index === null || index < 0 || index >= this.questions.length) {
      throw new AppError(400, 'No such question yet', 'VALIDATION');
    }
    const Q = this.questions[index];
    return {
      questionIndex: index,
      question: { text: Q.text, type: Q.type, correctAnswer: Q.correct },
      answers: this.activeParticipants().map((p) => {
        const a = p.answers.get(index);
        return {
          participantId: p.id, name: p.name, team: p.team,
          answer: a?.answer ?? null, correct: a?.correct ?? null, timeMs: a?.timeMs ?? null, points: a?.points ?? 0,
        };
      }),
    };
  }

  // ------------------------------------------------------------------ hand raise
  /** The organizer's list: one entry per player (their latest raise), raised hands first, oldest first. */
  handsList() {
    return [...this.hands.values()].sort((a, b) =>
      (a.state === b.state ? 0 : a.state === 'raised' ? -1 : 1) ||
      (a.state === 'raised' ? a.raisedAt - b.raisedAt : b.loweredAt - a.loweredAt));
  }

  raisedCount() { return [...this.hands.values()].filter((h) => h.state === 'raised').length; }

  handPayload(h) { return { hand: { ...h }, raisedCount: this.raisedCount() }; }

  /**
   * A player raises a hand, optionally with a short message. Raising again while the hand is up
   * only updates the message. Allowed in the lobby and while the contest runs (also when paused).
   */
  raiseHand(p, { message = '' } = {}) {
    if (p.kicked) throw new AppError(403, 'You were removed from this contest', 'KICKED');
    if (this.status === 'ended') throw new AppError(409, 'The contest has ended', 'ENDED');
    const t = now();
    if (p.lastHandAt && t - p.lastHandAt < env.HAND_COOLDOWN_MS) {
      throw new AppError(429, 'Please wait a moment before using the hand again', 'TOO_FAST');
    }
    p.lastHandAt = t;

    const text = String(message).replace(/\s+/g, ' ').trim().slice(0, env.HAND_MESSAGE_MAX);
    const prev = this.hands.get(p.id);
    const updated = !!prev && prev.state === 'raised';
    const hand = {
      id: updated ? prev.id : (this.handSeq += 1),
      participantId: p.id, name: p.name, team: p.team,
      message: text, state: 'raised',
      raisedAt: updated ? prev.raisedAt : t, loweredAt: null, loweredBy: null,
    };
    this.hands.set(p.id, hand);

    this.toAdmin('hand:raised', { ...this.handPayload(hand), updated, serverNow: t });
    this.toPlayer(p, 'hand:state', { hand: { ...hand } }); // keeps the player's other tab in sync
    this.pushState(p);
    return { hand: { ...hand } };
  }

  /** The player puts the hand down, or the organizer does (`by` = 'player' | 'admin' | 'removed'). */
  lowerHand(participantId, by = 'player') {
    const hand = this.hands.get(participantId);
    if (!hand || hand.state !== 'raised') {
      if (by === 'player') return { hand: hand ? { ...hand } : null }; // already down: nothing to do
      throw new AppError(409, 'That hand is not raised', 'NOT_RAISED');
    }
    const t = now();
    hand.state = 'lowered';
    hand.loweredAt = t;
    hand.loweredBy = by;

    this.toAdmin('hand:lowered', { ...this.handPayload(hand), serverNow: t });
    const p = this.participants.get(participantId);
    if (p && by !== 'removed') {
      this.toPlayer(p, 'hand:state', { hand: { ...hand } });
      this.pushState(p);
    }
    return { hand: { ...hand } };
  }

  lowerAllHands() {
    const ids = [...this.hands.values()].filter((h) => h.state === 'raised').map((h) => h.participantId);
    ids.forEach((pid) => this.lowerHand(pid, 'admin'));
    return { lowered: ids.length };
  }

  // ------------------------------------------------------------------ pause / resume
  assertNotPaused() {
    if (this.paused) throw new AppError(409, 'The contest is paused. Resume it first.', 'PAUSED');
  }

  /**
   * Freeze the contest for everybody: the question timer, the countdown and the auto-advance stop,
   * and answers are refused (PAUSED) until `resume`. Works during a countdown, a question or a result screen.
   * If the organizer forgets, the contest ends by itself after PAUSE_MAX_MINUTES.
   */
  pause() {
    if (this.status !== 'live') throw new AppError(409, 'Only a running contest can be paused', 'BAD_STATE');
    if (this.paused) throw new AppError(409, 'The contest is already paused', 'ALREADY_PAUSED');
    const t = now();
    let remainingMs = 0;
    if (this.phase === 'question' && this.q) remainingMs = Math.max(0, this.q.endsAt - t);
    else if (this.phase === 'countdown' && this.countdown) remainingMs = Math.max(0, this.countdown.startsAt - t);
    else if (this.phase === 'review' && this.advanceAt) remainingMs = Math.max(0, this.advanceAt - t);
    else if (this.phase === 'test' && this.test?.totalEndsAt) remainingMs = Math.max(0, this.test.totalEndsAt - t);

    this.clearTimer();
    this.paused = { at: t, phase: this.phase, remainingMs };
    if (this.test) this.pauseTest();
    this.pauseTimer = setTimeout(() => this.safeEnd('pause_timeout'), env.PAUSE_MAX_MINUTES * 60_000);
    this.pauseTimer.unref?.();

    this.toAll('contest:paused', {
      at: t, phase: this.phase, remainingMs, serverNow: t,
      ...(this.test ? { totalRemainingMs: this.test.totalEndsAt ? remainingMs : null } : {}),
    });
    return { paused: true, phase: this.phase, remainingMs };
  }

  /** Continue exactly where `pause` stopped: the paused time is not taken from the question. */
  resume() {
    if (!this.paused) throw new AppError(409, 'The contest is not paused', 'NOT_PAUSED');
    const { phase, remainingMs, at } = this.paused;
    const t = now();
    clearTimeout(this.pauseTimer);
    this.pauseTimer = null;
    this.paused = null;

    const payload = { phase, pausedMs: t - at, serverNow: t };
    if (phase === 'question' && this.q) {
      this.q.endsAt = t + remainingMs;
      this.q.startedAt += t - at; // answer speed (and the speed bonus) ignore the paused time
      this.armQuestionTimer();
      payload.endsAt = this.q.endsAt;
      this.toAll('contest:resumed', payload);
      this.toAll('question:time', { index: this.q.index, endsAt: this.q.endsAt, limitSeconds: Math.round(this.q.limitMs / 1000), serverNow: t });
    } else if (phase === 'countdown' && this.countdown) {
      this.countdown = { ...this.countdown, seconds: Math.max(1, Math.ceil(remainingMs / 1000)), startsAt: t + remainingMs, serverNow: t };
      this.timer = setTimeout(() => this.showQuestion(), remainingMs);
      payload.startsAt = this.countdown.startsAt;
      this.toAll('contest:resumed', payload);
      this.toAll('question:countdown', this.countdown);
    } else if (phase === 'test' && this.test) {
      this.resumeTest(t, remainingMs);
      payload.totalEndsAt = this.test.totalEndsAt;
      this.toAll('contest:resumed', payload);
    } else {
      if (phase === 'review') this.scheduleAfterReview(remainingMs || env.RESULT_PAUSE_SECONDS * 1000);
      this.toAll('contest:resumed', payload);
    }
    return { paused: false, phase };
  }

  /** End now (organizer, last question done, or organizer gone). Safe to call more than once. */
  async end(reason = 'ended_by_organizer') {
    if (this.status === 'ended') return this.endedInfo;
    const wasLive = this.status === 'live';
    if (this.phase === 'question') this.closeQuestion('contest_ended');
    if (this.test && wasLive) this.finalizeTest();
    this.clearTimer();
    clearTimeout(this.abandonTimer);
    clearTimeout(this.pauseTimer);
    this.pauseTimer = null;
    this.paused = null;
    this.status = 'ended';
    this.phase = 'ended';

    for (const r of this.pending.values()) this.io.to(r.socketId).emit('join:rejected', { reason: 'The contest has ended' });
    this.pending.clear();

    try {
      await this.dbChain; // let the last answers/scores reach the database first
      await query(
        'UPDATE history SET status = $2, ended_at = now(), winner = $3, end_reason = $4, peak_participants = $5 WHERE contest_id = $1',
        [this.id, wasLive ? 'finished' : 'cancelled', wasLive ? this.computeWinner() : null, endReasonOf(reason), this.peak],
      );
      // Everybody still inside when the contest ended: finished (it ran to its end) or left (it never started).
      await query(
        `UPDATE history_participants
            SET status = $2, finished_at = CASE WHEN $2 = 'finished' THEN now() END
          WHERE contest_id = $1 AND status = 'joined'`,
        [this.id, wasLive ? 'finished' : 'left'],
      );
    } catch (err) {
      console.error(`[contest ${this.id}] could not save the end state: ${err.message}`);
    }

    let results = null;
    if (wasLive) {
      try { results = await buildResults(this.id); } catch (err) { console.error(`[contest ${this.id}] results failed: ${err.message}`); }
    }
    this.endedInfo = {
      reason,
      resultsUrl: wasLive ? `/results/${signResultsToken(this.id)}` : null,
      results,
    };
    this.toAll('contest:ended', this.endedInfo);

    const cleanup = setTimeout(() => this.destroy(), env.CONTEST_CLEANUP_SECONDS * 1000);
    cleanup.unref?.();
    return this.endedInfo;
  }

  destroy() {
    this.io.in(this.room).socketsLeave([this.room, this.adminRoom, this.playersRoom, this.teamRoom(1), this.teamRoom(2)]);
    if (this.onClosed) this.onClosed(this);
  }

  async flushAnswers(q, rows) {
    if (rows.length) {
      await query(
        `INSERT INTO history_answers
           (contest_month, contest_id, participant_id, question_id, displayed_at, answered_at, selected_answer, is_correct)
         SELECT $1::date, $2::bigint, t.pid, $3::bigint, to_timestamp($4::double precision / 1000.0),
                CASE WHEN t.ans IS NULL THEN NULL ELSE to_timestamp(t.ans / 1000.0) END, t.sel, t.ok
           FROM unnest($5::bigint[], $6::text[], $7::double precision[], $8::boolean[]) AS t(pid, sel, ans, ok)
         ON CONFLICT DO NOTHING`,
        [
          this.monthKey, this.id, q.question.id, q.startedAt,
          rows.map(({ p }) => p.id),
          rows.map(({ a }) => a.answer),
          rows.map(({ a }) => a.answeredAt),
          rows.map(({ a }) => (a.answer === null ? null : a.correct)),
        ],
      );
    }
    const all = [...this.participants.values()];
    await query(
      `UPDATE history_participants hp SET score = v.score
         FROM unnest($1::bigint[], $2::int[]) AS v(id, score) WHERE hp.participant_id = v.id`,
      [all.map((p) => p.id), all.map((p) => p.score)],
    );
  }

  // ------------------------------------------------------------------ what clients receive
  publicInfo() {
    return { title: this.title, type: this.type, totalQuestions: this.questions.length };
  }

  selfView(p) {
    return { id: p.id, name: p.name, team: p.team, avatar: p.avatar, score: p.score };
  }

  /** Same payload for everyone; the organizer's copy also carries the correct answer. */
  questionPayload(forAdmin) {
    const q = this.q;
    const Q = q.question;
    return {
      index: q.index,
      number: q.index + 1,
      total: this.questions.length,
      id: Q.id,
      type: Q.type,                                  // 'mcq' -> options, 'subjective' -> input field
      text: Q.text,
      options: Q.type === 'mcq' ? Q.options : null,
      image: Q.image ?? null,                          // { imageId, url, alt, width, height } or null
      optionImages: Q.type === 'mcq' ? Q.optionImages ?? null : null,   // { A, B, C, D } each an image or null
      category: Q.category,
      difficulty: Q.difficulty,
      startedAt: q.startedAt,
      endsAt: q.endsAt,
      limitSeconds: Math.round(q.limitMs / 1000),
      serverNow: now(),
      ...(forAdmin ? { correctAnswer: Q.correct } : {}),
    };
  }

  stateOf(p) {
    if (p.kicked) return 'kicked';
    if (!p.connected) return 'offline';
    if (this.test) return this.testOf(p).finished ? 'finished' : 'idle';
    if (this.phase === 'question' && this.q) {
      if (this.q.answers.has(p.id)) return 'answered';
      if (this.q.locks.has(p.id)) return 'locked';
    }
    return 'idle';
  }

  /** One avatar on the organizer's screen (below the question). */
  adminView(p) {
    const a = this.q && (this.phase === 'question' || this.phase === 'review') ? this.q.answers.get(p.id) : null;
    return {
      id: p.id, name: p.name, team: p.team, avatar: p.avatar, score: p.score, connected: p.connected,
      state: this.stateOf(p),
      handRaised: this.hands.get(p.id)?.state === 'raised',
      ...(this.test ? this.progressOf(p) : {}),
      answer: a ? { answer: a.answer, correct: a.correct, timeMs: a.timeMs } : null,
    };
  }

  pushState(p) {
    this.toAdmin('participant:state', { participant: this.adminView(p) });
  }

  buildResult(q) {
    const Q = q.question;
    return {
      index: q.index,
      total: this.questions.length,
      isLast: q.index >= this.questions.length - 1,
      correct: { answer: Q.correct, text: Q.type === 'mcq' ? Q.options[Q.correct] : Q.correct },
      leaderboard: this.leaderboard(),
      nextIn: this.settings.autoAdvance ? env.RESULT_PAUSE_SECONDS : null, // null = waits for the organizer
      ...this.extraResultFields(),
    };
  }

  adminResult() {
    const r = this.lastResult;
    return {
      ...r,
      answers: this.activeParticipants().map((p) => {
        const a = p.answers.get(r.index);
        return {
          participantId: p.id, name: p.name, team: p.team,
          answer: a?.answer ?? null, correct: a?.correct ?? null, timeMs: a?.timeMs ?? null, points: a?.points ?? 0,
        };
      }),
    };
  }

  resultFor(p) {
    const r = this.lastResult;
    if (!r) return null;
    const a = p.answers.get(r.index);
    const mine = r.leaderboard.find((x) => x.id === p.id);
    return {
      index: r.index,
      total: r.total,
      isLast: r.isLast,
      correct: r.correct,
      yourAnswer: a?.answer ?? null,
      wasCorrect: Boolean(a?.correct),
      pointsGained: a?.points ?? 0,
      score: p.score,
      rank: mine ? mine.rank : null,
      leaderboard: r.leaderboard.slice(0, env.LEADERBOARD_SIZE),
      nextIn: r.nextIn,
      ...(r.teams ? { teams: r.teams } : {}),
    };
  }

  snapshotForAdmin() {
    return {
      contestId: this.id,
      title: this.title,
      type: this.type,
      code: this.code,
      joinPath: `/join/${this.code}`,
      status: this.status,
      phase: this.phase,
      joinOpen: this.joinOpen,
      paused: this.paused,
      test: this.test ? this.adminTestView() : null,
      reports: this.reports,
      hands: this.handsList(),
      raisedCount: this.raisedCount(),
      settings: this.settings,
      capacity: this.capacity,
      totalQuestions: this.questions.length,
      questionIndex: this.qIndex,
      participants: this.activeParticipants().map((p) => this.adminView(p)),
      pending: [...this.pending.values()].map((r) => ({ requestId: r.id, name: r.name, at: r.at })),
      question: this.phase === 'question' ? this.questionPayload(true) : null,
      countdown: this.phase === 'countdown' ? this.countdown : null,
      result: this.phase === 'review' ? this.adminResult() : null,
      leaderboard: this.leaderboard(),
      ...this.extraResultFields(),
      ended: this.endedInfo,
    };
  }

  /** Everything a player's screen needs to redraw after joining or reconnecting. */
  snapshotFor(p) {
    const out = { contest: this.publicInfo(), me: this.selfView(p), status: this.status, phase: this.phase, paused: this.paused ? { remainingMs: this.paused.remainingMs } : null, hand: this.hands.get(p.id) ?? null };
    if (this.phase === 'countdown') out.countdown = this.countdown;
    if (this.phase === 'question' && this.q) {
      out.question = this.questionPayload(false);
      const a = this.q.answers.get(p.id);
      out.myAnswer = a ? { answer: a.answer } : null;
      out.locked = this.q.locks.get(p.id) ?? null;
    }
    if (this.phase === 'test' && this.test) out.test = this.testViewFor(p);
    if (this.phase === 'review') out.result = this.resultFor(p);
    if (this.phase === 'ended') out.resultsUrl = this.endedInfo?.resultsUrl ?? null;
    return out;
  }

  // ------------------------------------------------------------------ hooks (overridden by subclasses)
  /** Versus: returns 1 or 2. Test mode has no teams. */
  pickTeam() { return null; }

  validateStart() {
    if (this.activeCount() < 1) throw new AppError(409, 'Let at least one player in before starting', 'NO_PLAYERS');
  }

  validateCapacity(next) {
    const cap = capacityOf(this.type, next);
    if (cap < this.activeCount()) {
      throw new AppError(409, `${this.activeCount()} players are already in; remove some before lowering the limit`, 'CAPACITY');
    }
  }

  /** Called after an accepted answer. Returns the participants that just got locked out. */
  applyLocks() { return []; }

  extraResultFields() { return {}; }

  /** Name stored in history.winner. */
  computeWinner() {
    const top = this.leaderboard()[0];
    return top ? top.name : null;
  }
}

Object.assign(Contest.prototype, require('./selfPaced')); // self-paced test mode

module.exports = { Contest };
