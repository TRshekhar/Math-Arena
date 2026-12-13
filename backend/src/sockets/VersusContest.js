'use strict';

const { AppError } = require('../utils/AppError');
const { query } = require('../db/pool');
const { Contest } = require('./Contest');

/**
 * Versus mode: an organizer and two teams.
 *
 * Settings (all changeable by the organizer before AND during the contest):
 *   teamSize            players allowed in each team (total never exceeds MAX_PARTICIPANTS)
 *   lockTeammates       MCQ: once one member answers, the rest of that team is locked out
 *   otherTeamCanAnswer  false: once one team answered, the other team is locked out too
 */
class VersusContest extends Contest {
  teamName(team) { return this.settings.teamNames[team - 1]; }

  members(team) { return this.activeParticipants().filter((p) => p.team === team); }

  teamCounts() { return { 1: this.members(1).length, 2: this.members(2).length }; }

  /** Organizer chose a team -> use it if it has room. No choice -> the emptier team. */
  pickTeam(requested) {
    const counts = this.teamCounts();
    const size = this.settings.teamSize;

    if (requested !== undefined && requested !== null) {
      if (requested !== 1 && requested !== 2) throw new AppError(400, 'team must be 1 or 2', 'VALIDATION');
      if (counts[requested] >= size) throw new AppError(409, `${this.teamName(requested)} is full`, 'TEAM_FULL');
      return requested;
    }
    const open = [1, 2].filter((t) => counts[t] < size);
    if (!open.length) throw new AppError(409, 'Both teams are full', 'FULL');
    return open.sort((a, b) => counts[a] - counts[b])[0]; // equal -> team 1
  }

  /** Organizer moves a player to the other team (or to a given team). */
  moveParticipant(participantId, team) {
    const p = this.participants.get(participantId);
    if (!p || p.kicked) throw new AppError(404, 'Participant not found', 'NOT_FOUND');
    if (team !== 1 && team !== 2) throw new AppError(400, 'team must be 1 or 2', 'VALIDATION');
    if (p.team === team) return this.adminView(p);
    if (this.members(team).length >= this.settings.teamSize) {
      throw new AppError(409, `${this.teamName(team)} is full`, 'TEAM_FULL');
    }

    const sock = p.socketId ? this.io.sockets.sockets.get(p.socketId) : null;
    if (sock) {
      sock.leave(this.teamRoom(p.team));
      sock.join(this.teamRoom(team));
    }
    p.team = team;
    this.queueDb(() => query('UPDATE history_participants SET team = $2 WHERE participant_id = $1', [participantId, team]));
    this.toPlayer(p, 'team:changed', { team, teamName: this.teamName(team) });
    this.pushState(p);
    this.toAdmin('teams:updated', { teams: this.teamScores() });
    return this.adminView(p);
  }

  validateStart() {
    super.validateStart();
    if (!this.members(1).length || !this.members(2).length) {
      throw new AppError(409, 'Each team needs at least one player before starting', 'NO_TEAM_PLAYERS');
    }
  }

  validateCapacity(next) {
    for (const t of [1, 2]) {
      const n = this.members(t).length;
      if (n > next.teamSize) {
        throw new AppError(409, `${this.teamName(t)} already has ${n} players; remove some before lowering the team size`, 'CAPACITY');
      }
    }
  }

  /**
   * An answer was accepted from `p`. Lock out whoever may no longer answer this question
   * and return them so the base class can tell them (answer:locked).
   */
  applyLocks(p) {
    const q = this.q;
    const locked = [];
    const lock = (target, reason) => {
      if (target.id === p.id || target.kicked || q.answers.has(target.id) || q.locks.has(target.id)) return;
      q.locks.set(target.id, reason);
      locked.push(target);
    };

    if (q.question.type === 'mcq' && this.settings.lockTeammates) {
      for (const mate of this.members(p.team)) lock(mate, 'team_answered');
    }
    if (!this.settings.otherTeamCanAnswer) {
      for (const rival of this.members(p.team === 1 ? 2 : 1)) lock(rival, 'other_team_answered');
    }
    return locked;
  }

  /** A player who joins in the middle of a question must obey locks that already apply to their team. */
  syncLock(p) {
    const q = this.q;
    if (this.phase !== 'question' || !q || q.answers.has(p.id) || q.locks.has(p.id)) return;
    const answeredBy = (team) => this.members(team).some((m) => m.id !== p.id && q.answers.has(m.id));

    if (q.question.type === 'mcq' && this.settings.lockTeammates && answeredBy(p.team)) {
      q.locks.set(p.id, 'team_answered');
    } else if (!this.settings.otherTeamCanAnswer && answeredBy(p.team === 1 ? 2 : 1)) {
      q.locks.set(p.id, 'other_team_answered');
    }
  }

  snapshotFor(p) {
    this.syncLock(p);
    return super.snapshotFor(p);
  }

  teamScores() {
    return [1, 2].map((t) => {
      const members = this.members(t);
      return {
        team: t,
        name: this.teamName(t),
        score: members.reduce((n, m) => n + m.score, 0),
        correct: members.reduce((n, m) => n + m.correctCount, 0),
        players: members.length,
      };
    });
  }

  extraResultFields() { return { teams: this.teamScores() }; }

  publicInfo() {
    return { ...super.publicInfo(), teamNames: this.settings.teamNames, teamSize: this.settings.teamSize };
  }

  selfView(p) {
    return { ...super.selfView(p), teamName: this.teamName(p.team) };
  }

  /** Stored in history.winner: the winning team's name, or 'draw'. */
  computeWinner() {
    const [a, b] = this.teamScores();
    if (a.score === b.score) return 'draw';
    return (a.score > b.score ? a : b).name;
  }
}

module.exports = { VersusContest };
