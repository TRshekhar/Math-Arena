'use strict';

/**
 * Self-paced test contests (test type only). Mixed into Contest.prototype (see the bottom of Contest.js).
 *
 * Instead of one question at a time, every contestant gets all questions at once (`test:state`) and moves
 * between them freely. Timers:
 *   timing "total"       one clock for the whole test (totalEndsAt, same for everybody)
 *   timing "perQuestion" every contestant has a time budget for each question, counted only while that
 *                        question is open on their screen (they tell us with `test:focus`)
 *   timing "both"        both of the above
 * A contestant can change an answer until its question locks. The FINAL saved answer of each question is
 * what is scored and stored in history_answers when the test ends.
 *
 * Phase: lobby -> test -> ended. Ends with reason `time_up`, `all_finished` or `ended_by_organizer`.
 */

const { env } = require('../config/env');
const { query } = require('../db/pool');
const { AppError } = require('../utils/AppError');
const { normalizeAnswer, judge, pointsFor } = require('./scoring');

const now = () => Date.now();
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const TIMINGS = ['total', 'perQuestion', 'both'];

module.exports = {
  // ------------------------------------------------------------------ setup
  /** Validates the `test` option of admin:start. Returns { timing, totalSeconds, questionSeconds }. */
  parseTestOptions(opt) {
    if (this.type !== 'test') throw new AppError(409, 'Self-paced timers only apply to test contests', 'BAD_STATE');
    if (!opt || !TIMINGS.includes(opt.timing)) throw new AppError(400, 'timing must be total, perQuestion or both', 'VALIDATION');
    const usesTotal = opt.timing !== 'perQuestion';
    const usesQuestion = opt.timing !== 'total';
    const inRange = (n, lo, hi) => Number.isInteger(n) && n >= lo && n <= hi;
    if (usesTotal && !inRange(opt.totalSeconds, env.TEST_TOTAL_MIN_SECONDS, env.TEST_TOTAL_MAX_SECONDS)) {
      throw new AppError(400, `totalSeconds must be between ${env.TEST_TOTAL_MIN_SECONDS} and ${env.TEST_TOTAL_MAX_SECONDS}`, 'VALIDATION');
    }
    if (usesQuestion && !inRange(opt.questionSeconds, env.QUESTION_TIME_MIN_SECONDS, env.QUESTION_TIME_MAX_SECONDS)) {
      throw new AppError(400, `questionSeconds must be between ${env.QUESTION_TIME_MIN_SECONDS} and ${env.QUESTION_TIME_MAX_SECONDS}`, 'VALIDATION');
    }
    return {
      timing: opt.timing,
      totalSeconds: usesTotal ? opt.totalSeconds : null,
      questionSeconds: usesQuestion ? opt.questionSeconds : null,
    };
  },

  /** Called by start() right after `contest:started`. */
  beginSelfPaced(cfg) {
    const t = now();
    this.test = { ...cfg, startedAt: t, totalEndsAt: cfg.totalSeconds ? t + cfg.totalSeconds * 1000 : null };
    this.phase = 'test';
    this.qIndex = -1;
    this.q = null;
    this.countdown = null;
    this.lastResult = null;
    this.armTestTimer();
    this.toPlayers('test:state', this.testStatePayload(false));
    this.toAdmin('test:state', this.testStatePayload(true));
    this.toAdmin('participants:list', { participants: this.activeParticipants().map((p) => this.adminView(p)) });
  },

  armTestTimer() {
    this.clearTimer();
    if (!this.test.totalEndsAt) return;
    const wait = Math.max(0, this.test.totalEndsAt + env.ANSWER_GRACE_MS - now());
    this.timer = setTimeout(() => this.safeEnd('time_up'), wait);
    this.timer.unref?.();
  },

  // ------------------------------------------------------------------ payloads
  testQuestions(forAdmin) {
    return this.questions.map((Q, index) => ({
      index, number: index + 1, total: this.questions.length,
      id: Q.id, type: Q.type, text: Q.text,
      options: Q.type === 'mcq' ? Q.options : null,
      image: Q.image ?? null,
      optionImages: Q.type === 'mcq' ? Q.optionImages ?? null : null,
      category: Q.category, difficulty: Q.difficulty,
      ...(forAdmin ? { correctAnswer: Q.correct } : {}),
    }));
  },

  testClock() {
    const T = this.test;
    return {
      timing: T.timing, totalSeconds: T.totalSeconds, questionSeconds: T.questionSeconds,
      startedAt: T.startedAt, totalEndsAt: T.totalEndsAt,
      totalRemainingMs: this.testTotalRemaining(),
    };
  },

  testTotalRemaining() {
    const T = this.test;
    if (!T.totalEndsAt) return null;
    return this.paused ? this.paused.remainingMs : Math.max(0, T.totalEndsAt - now());
  },

  testStatePayload(forAdmin) {
    return { ...this.testClock(), serverNow: now(), totalQuestions: this.questions.length, questions: this.testQuestions(forAdmin) };
  },

  testTimePayload() {
    const T = this.test;
    return { timing: T.timing, totalEndsAt: T.totalEndsAt, totalSeconds: T.totalSeconds, questionSeconds: T.questionSeconds, serverNow: now() };
  },

  adminTestView() {
    return { ...this.testClock(), totalQuestions: this.questions.length, questions: this.testQuestions(true) };
  },

  // ------------------------------------------------------------------ per-contestant state
  testOf(p) {
    if (!p.test) {
      p.test = { locked: new Set(), spent: new Map(), current: null, focusAt: null, finished: false, lockTimer: null };
    }
    return p.test;
  },

  progressOf(p) {
    const t = this.testOf(p);
    return { attempted: p.answers.size, total: this.questions.length, current: t.current, finished: t.finished };
  },

  emitProgress(p) {
    this.toAdmin('participant:progress', { participantId: p.id, ...this.progressOf(p) });
  },

  questionBudgetMs() { return this.test.questionSeconds ? this.test.questionSeconds * 1000 : null; },

  /** Time this contestant has spent with question `i` open (includes the running stretch). */
  testSpentMs(p, i) {
    const t = this.testOf(p);
    return (t.spent.get(i) || 0) + (t.current === i && t.focusAt ? now() - t.focusAt : 0);
  },

  /** Per-question time left, or null when there is no per-question timer. */
  testQuestionRemaining(p, i) {
    const budget = this.questionBudgetMs();
    if (budget === null) return null;
    if (this.testOf(p).locked.has(i)) return 0;
    return Math.max(0, budget - this.testSpentMs(p, i));
  },

  /** Adds the running stretch to the question's spent time and stops the clock. */
  stopFocusClock(p) {
    const t = this.testOf(p);
    clearTimeout(t.lockTimer);
    t.lockTimer = null;
    if (t.current !== null && t.focusAt) {
      t.spent.set(t.current, (t.spent.get(t.current) || 0) + (now() - t.focusAt));
    }
    t.focusAt = null;
  },

  /** Starts counting the open question (if it is unlocked) and schedules its lock. */
  startFocusClock(p) {
    const t = this.testOf(p);
    if (this.paused || t.finished || t.current === null || t.locked.has(t.current)) return;
    t.focusAt = now();
    const budget = this.questionBudgetMs();
    if (budget === null) return;
    const index = t.current;
    const wait = Math.max(0, budget - (t.spent.get(index) || 0));
    t.lockTimer = setTimeout(() => this.lockTestQuestion(p, index), wait);
    t.lockTimer.unref?.();
  },

  lockTestQuestion(p, index) {
    const t = this.testOf(p);
    if (t.locked.has(index) || t.finished || this.phase !== 'test') return;
    if (t.current === index) this.stopFocusClock(p);
    t.locked.add(index);
    t.spent.set(index, this.questionBudgetMs() ?? t.spent.get(index) ?? 0);
    this.toPlayer(p, 'test:locked', { questionIndex: index });
    this.emitProgress(p);
    // Every question locked: nothing left to do, so the contestant is finished.
    if (t.locked.size >= this.questions.length) this.finishContestant(p);
  },

  recomputeTestScore(p) {
    p.score = 0;
    p.correctCount = 0;
    p.totalCorrectMs = 0;
    for (const a of p.answers.values()) {
      p.score += a.points;
      if (a.correct) { p.correctCount += 1; p.totalCorrectMs += a.timeMs || 0; }
    }
  },

  // ------------------------------------------------------------------ player actions
  assertSelfPaced() {
    if (!this.test) throw new AppError(409, 'This contest is not a self-paced test', 'NOT_SELF_PACED');
  },

  assertTestOpen(p) {
    this.assertSelfPaced();
    if (p.kicked) throw new AppError(403, 'You were removed from this contest', 'KICKED');
    if (this.paused) throw new AppError(409, 'The contest is paused', 'PAUSED');
    if (this.phase !== 'test') throw new AppError(409, 'The test is not running', 'NO_QUESTION');
    if (this.testOf(p).finished) throw new AppError(409, 'You already finished the test', 'FINISHED');
    const T = this.test;
    if (T.totalEndsAt && now() > T.totalEndsAt + env.ANSWER_GRACE_MS) throw new AppError(409, "Time's up", 'TIME_UP');
  },

  assertQuestionIndex(index) {
    if (!Number.isInteger(index) || index < 0 || index >= this.questions.length) {
      throw new AppError(400, 'No such question', 'VALIDATION');
    }
  },

  /** test:focus - the contestant opened question `questionIndex`. */
  testFocus(p, { questionIndex }) {
    this.assertTestOpen(p);
    this.assertQuestionIndex(questionIndex);
    const t = this.testOf(p);
    this.stopFocusClock(p);
    t.current = questionIndex;
    this.startFocusClock(p);
    this.emitProgress(p);
    return {
      questionIndex,
      locked: t.locked.has(questionIndex),
      remainingMs: this.testQuestionRemaining(p, questionIndex),
      totalEndsAt: this.test.totalEndsAt,
      serverNow: now(),
    };
  },

  /** answer:submit in a self-paced test: any unlocked question, any time; the last answer wins. */
  submitTestAnswer(p, { questionIndex, answer }) {
    this.assertTestOpen(p);
    this.assertQuestionIndex(questionIndex);
    const t = this.testOf(p);
    if (!t.locked.has(questionIndex) && t.current === questionIndex && this.questionBudgetMs() !== null
      && this.testQuestionRemaining(p, questionIndex) + env.ANSWER_GRACE_MS <= 0) {
      this.lockTestQuestion(p, questionIndex); // the lock timer is a moment late
    }
    if (t.locked.has(questionIndex)) throw new AppError(409, 'This question is locked', 'LOCKED');

    const Q = this.questions[questionIndex];
    const value = normalizeAnswer(Q.type, answer);
    const correct = judge(Q, value);
    const prev = p.answers.get(questionIndex);
    const record = {
      answer: value, answeredAt: now(), timeMs: this.testSpentMs(p, questionIndex),
      correct, points: pointsFor(correct, 0, 0), // no speed bonus: everybody paces themselves
    };
    p.answers.set(questionIndex, record);
    this.recomputeTestScore(p);

    this.toAdmin('answer:live', {
      questionIndex, participantId: p.id, name: p.name, team: p.team,
      answer: value, correct, timeMs: record.timeMs, points: record.points, changed: !!prev,
    });
    this.emitProgress(p);
    this.pushState(p);
    return { accepted: true, questionIndex, changed: !!prev, attempted: p.answers.size, total: this.questions.length };
  },

  /** test:finish - submit early. */
  testFinish(p) {
    this.assertSelfPaced();
    if (p.kicked) throw new AppError(403, 'You were removed from this contest', 'KICKED');
    if (this.paused) throw new AppError(409, 'The contest is paused', 'PAUSED');
    if (this.phase !== 'test') throw new AppError(409, 'The test is not running', 'NO_QUESTION');
    this.finishContestant(p);
    return { finished: true, attempted: p.answers.size, total: this.questions.length };
  },

  finishContestant(p) {
    const t = this.testOf(p);
    if (t.finished) return;
    this.stopFocusClock(p);
    t.finished = true;
    this.queueDb(() => query("UPDATE history_participants SET status = 'finished', finished_at = now() WHERE participant_id = $1 AND status = 'joined'", [p.id]));
    this.emitProgress(p);
    this.pushState(p);
    this.checkAllFinished();
  },

  /** Everyone still connected has finished -> end the test. */
  checkAllFinished() {
    if (!this.test || this.paused || this.phase !== 'test') return;
    const eligible = this.activeParticipants().filter((p) => p.connected);
    if (!eligible.length) return;
    if (eligible.every((p) => this.testOf(p).finished)) this.safeEnd('all_finished');
  },

  clearParticipantTimer(p) {
    if (p.test) { clearTimeout(p.test.lockTimer); p.test.lockTimer = null; }
  },

  /** question:report - the "Report question" tool. */
  reportQuestion(p, { questionIndex, reason, message = '' }) {
    this.assertSelfPaced();
    if (p.kicked) throw new AppError(403, 'You were removed from this contest', 'KICKED');
    if (this.status !== 'live') throw new AppError(409, 'The test is not running', 'NO_QUESTION');
    this.assertQuestionIndex(questionIndex);
    if (this.reports.some((r) => r.participantId === p.id && r.questionIndex === questionIndex)) {
      throw new AppError(409, 'You already reported this question', 'ALREADY_REPORTED');
    }
    const report = {
      id: this.reports.length + 1,
      questionIndex, questionId: this.questions[questionIndex].id,
      participantId: p.id, name: p.name, team: p.team,
      reason: String(reason).trim().slice(0, 40),
      message: String(message).replace(/\s+/g, ' ').trim().slice(0, env.REPORT_MESSAGE_MAX),
      at: now(),
    };
    this.reports.push(report);
    this.toAdmin('question:reported', { report });
    return { report };
  },

  // ------------------------------------------------------------------ organizer: time
  /** admin:setTime in a test: moves the total end time (timing total/both) or the per-question time. */
  setTestTime({ seconds, deltaSeconds }) {
    const T = this.test;
    if (T.timing !== 'perQuestion') {
      const target = seconds !== undefined ? seconds : T.totalSeconds + deltaSeconds;
      const total = clamp(target, env.TEST_TOTAL_MIN_SECONDS, env.TEST_TOTAL_MAX_SECONDS);
      T.totalEndsAt += (total - T.totalSeconds) * 1000;
      T.totalSeconds = total;
      const payload = this.testTimePayload();
      this.toAll('test:time', payload);
      if (T.totalEndsAt <= now()) {
        this.safeEnd('time_up');
        return { ...payload, closed: true };
      }
      this.armTestTimer();
      return payload;
    }
    const target = seconds !== undefined ? seconds : T.questionSeconds + deltaSeconds;
    T.questionSeconds = clamp(target, env.QUESTION_TIME_MIN_SECONDS, env.QUESTION_TIME_MAX_SECONDS);
    for (const p of this.activeParticipants()) {
      const t = this.testOf(p);
      if (t.finished || t.current === null || t.locked.has(t.current)) continue;
      this.stopFocusClock(p);
      if (this.testQuestionRemaining(p, t.current) <= 0) this.lockTestQuestion(p, t.current);
      else this.startFocusClock(p);
    }
    const payload = this.testTimePayload();
    this.toAll('test:time', payload);
    return payload;
  },

  // ------------------------------------------------------------------ pause / resume / end
  pauseTest() {
    for (const p of this.activeParticipants()) this.stopFocusClock(p);
  },

  resumeTest(t, remainingMs) {
    if (this.test.totalEndsAt) this.test.totalEndsAt = t + remainingMs;
    this.armTestTimer();
    for (const p of this.activeParticipants()) this.startFocusClock(p);
  },

  /** Called from end(): freeze everyone and queue the answers for the database. */
  finalizeTest() {
    for (const p of this.participants.values()) {
      this.stopFocusClock(p);
      this.testOf(p).finished = true;
    }
    this.queueDb(() => this.flushTest());
  },

  /** One history_answers row per contestant and question: the final saved answer, or an empty row. */
  async flushTest() {
    const pid = []; const qid = []; const disp = []; const ans = []; const sel = []; const ok = [];
    for (const p of this.activeParticipants()) {
      this.questions.forEach((Q, i) => {
        const a = p.answers.get(i);
        pid.push(p.id);
        qid.push(Q.id);
        disp.push(a ? Math.max(this.test.startedAt, a.answeredAt - (a.timeMs || 0)) : this.test.startedAt);
        ans.push(a ? a.answeredAt : null);
        sel.push(a ? a.answer : null);
        ok.push(a ? a.correct : null);
      });
    }
    if (pid.length) {
      await query(
        `INSERT INTO history_answers
           (contest_month, contest_id, participant_id, question_id, displayed_at, answered_at, selected_answer, is_correct)
         SELECT $1::date, $2::bigint, t.pid, t.qid, to_timestamp(t.disp / 1000.0),
                CASE WHEN t.ans IS NULL THEN NULL ELSE to_timestamp(t.ans / 1000.0) END, t.sel, t.ok
           FROM unnest($3::bigint[], $4::bigint[], $5::double precision[], $6::double precision[], $7::text[], $8::boolean[])
                AS t(pid, qid, disp, ans, sel, ok)
         ON CONFLICT DO NOTHING`,
        [this.monthKey, this.id, pid, qid, disp, ans, sel, ok],
      );
    }
    const all = [...this.participants.values()];
    await query(
      `UPDATE history_participants hp SET score = v.score
         FROM unnest($1::bigint[], $2::int[]) AS v(id, score) WHERE hp.participant_id = v.id`,
      [all.map((p) => p.id), all.map((p) => p.score)],
    );
  },

  // ------------------------------------------------------------------ snapshot for one contestant
  testViewFor(p) {
    const t = this.testOf(p);
    const answers = {};
    for (const [i, a] of p.answers) answers[i] = a.answer;
    return {
      ...this.testClock(),
      totalQuestions: this.questions.length,
      questions: this.testQuestions(false),
      answers,
      locked: [...t.locked].sort((a, b) => a - b),
      remaining: {
        totalMs: this.testTotalRemaining(),
        questions: this.questions.map((_, i) => this.testQuestionRemaining(p, i)),
      },
      current: t.current,
      finished: t.finished,
    };
  },
};
