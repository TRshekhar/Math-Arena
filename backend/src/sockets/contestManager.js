'use strict';

const { env } = require('../config/env');
const { query } = require('../db/pool');
const { AppError } = require('../utils/AppError');
const images = require('../modules/images/images.service');
const { VersusContest } = require('./VersusContest');
const { TestContest } = require('./TestContest');

/**
 * Registry of the contests that are open in memory. Several contests can run in parallel;
 * each one is a separate object with its own socket rooms, timers and players.
 */
class ContestManager {
  constructor() {
    this.io = null;
    this.byId = new Map();     // contest_id -> Contest
    this.byCode = new Map();   // JOIN CODE  -> Contest
    this.opening = new Map();  // contest_id -> Promise (stops a double click opening it twice)
  }

  attach(io) { this.io = io; }

  getById(id) { return this.byId.get(Number(id)); }

  getByCode(code) { return this.byCode.get(String(code ?? '').trim().toUpperCase()); }

  /** For the super-admin "live" page and the system samples: what is running right now (from memory). */
  liveStats(io = this.io) {
    return {
      connectedSockets: io?.engine?.clientsCount ?? 0,
      contests: this.openContests().map((c) => ({
        contestId: c.id, hostId: c.hostId, title: c.title, type: c.type, status: c.status, phase: c.phase,
        paused: Boolean(c.paused), selfPaced: Boolean(c.test),
        players: c.activeCount(),
        connectedPlayers: c.activeParticipants().filter((p) => p.connected).length,
        pending: c.pending.size,
      })),
    };
  }

  /** Contests that have not ended yet (an ended one stays in memory briefly for late results). */
  openContests() { return [...this.byId.values()].filter((c) => c.status !== 'ended'); }

  countForHost(hostId) { return this.openContests().filter((c) => c.hostId === hostId).length; }

  listForHost(hostId) {
    return this.openContests()
      .filter((c) => c.hostId === hostId)
      .map((c) => ({
        contestId: c.id, title: c.title, type: c.type, status: c.status, phase: c.phase,
        code: c.code, joinPath: `/join/${c.code}`, participants: c.activeCount(), pending: c.pending.size,
      }));
  }

  /** Opens a scheduled contest for its organizer (or returns it if it is already open). */
  open({ contestId, hostId }) {
    const id = Number(contestId);
    const existing = this.byId.get(id);
    if (existing) {
      if (existing.hostId !== hostId) return Promise.reject(new AppError(403, 'This is not your contest', 'FORBIDDEN'));
      return Promise.resolve(existing);
    }
    if (!this.opening.has(id)) {
      this.opening.set(id, this.load(id, hostId).finally(() => this.opening.delete(id)));
    }
    return this.opening.get(id);
  }

  async load(id, hostId) {
    if (!this.io) throw new Error('ContestManager is not attached to Socket.io yet');
    if (this.openContests().length >= env.MAX_LIVE_CONTESTS) {
      throw new AppError(503, 'The server is at its contest limit. Try again later.', 'SERVER_BUSY');
    }
    if (this.countForHost(hostId) >= env.MAX_PARALLEL_CONTESTS_PER_ADMIN) {
      throw new AppError(429, `You can run at most ${env.MAX_PARALLEL_CONTESTS_PER_ADMIN} contests at the same time`, 'TOO_MANY_CONTESTS');
    }

    const { rows } = await query('SELECT * FROM history WHERE contest_id = $1 AND user_id = $2', [id, hostId]);
    const row = rows[0];
    if (!row) throw new AppError(404, 'Contest not found', 'NOT_FOUND');
    if (row.device_mode === 'single') {
      throw new AppError(409, 'This is a single-screen contest. Play it through /api/contests/:id/screen', 'WRONG_MODE');
    }
    if (row.status !== 'scheduled') throw new AppError(409, `A ${row.status} contest cannot be opened`, 'BAD_STATE');
    if (!row.join_code || !row.join_pin_hash) throw new AppError(409, 'This contest has no join code or PIN', 'BAD_STATE');

    const questions = await this.loadQuestions(id);
    if (!questions.length) throw new AppError(409, 'This contest has no questions', 'NO_QUESTIONS');

    const Klass = row.contest_type === 'versus' ? VersusContest : TestContest;
    const contest = new Klass({ io: this.io, row, questions, onClosed: (c) => this.remove(c) });
    this.byId.set(id, contest);
    this.byCode.set(contest.code, contest);
    return contest;
  }

  /** Questions in the order asked, with the time limit saved in history_questions. */
  async loadQuestions(contestId) {
    const { rows } = await query(
      `SELECT hq.question_id, hq.question_text, hq.question_type, hq.difficulty, hq.category,
              hq.option_a, hq.option_b, hq.option_c, hq.option_d, hq.correct_answer,
              hq.position, hq.time_limit_seconds
         FROM history_questions hq
        WHERE hq.contest_id = $1 ORDER BY hq.position`,
      [contestId],
    );
    const imgs = await images.loadForHistory(contestId);
    return rows.map((r) => ({
      image: imgs.get(r.question_id)?.Q ?? null,
      optionImages: r.question_type === 'mcq'
        ? Object.fromEntries(['A', 'B', 'C', 'D'].map((k) => [k, imgs.get(r.question_id)?.[k] ?? null]))
        : null,
      id: r.question_id,
      position: r.position,
      type: r.question_type,
      text: r.question_text,
      options: r.question_type === 'mcq' ? { A: r.option_a, B: r.option_b, C: r.option_c, D: r.option_d } : null,
      correct: r.correct_answer,
      difficulty: r.difficulty,
      category: r.category,
      limitSeconds: r.time_limit_seconds,
    }));
  }

  remove(contest) {
    if (this.byId.get(contest.id) === contest) this.byId.delete(contest.id);
    if (this.byCode.get(contest.code) === contest) this.byCode.delete(contest.code);
  }

  /**
   * On boot: socket contests left "live" by a crash can never continue, so mark them cancelled.
   * Single-screen contests keep no state in memory, so they survive a restart (the maintenance job
   * cancels the ones that were abandoned).
   */
  async cancelOrphans() {
    const { rowCount } = await query(
      "UPDATE history SET status = 'cancelled', ended_at = now(), end_reason = 'auto_ended' WHERE status = 'live' AND device_mode = 'multi'",
    );
    return rowCount;
  }

  /** On shutdown: finish every open contest so results and scores are saved. */
  async shutdown() {
    await Promise.all(this.openContests().map((c) => c.safeEnd('server_shutdown')));
  }
}

const manager = new ContestManager();

module.exports = { manager, ContestManager };
