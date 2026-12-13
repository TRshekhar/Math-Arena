'use strict';

const EMOJIS = ['🦊', '🐼', '🐯', '🦁', '🐸', '🐙', '🦄', '🐵', '🐧', '🦉', '🐢', '🐬',
  '🦋', '🐝', '🦖', '🐳', '🦀', '🐞', '🐨', '🦔', '🐰', '🦒', '🐲', '🦜'];

// FNV-1a: small deterministic hash so a player keeps the same avatar after reconnecting
function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Virtual avatar: an emoji on a coloured disc. The frontend draws the name above the head. */
function makeAvatar(id, name) {
  const h = hash(`${id}:${name}`);
  return { emoji: EMOJIS[h % EMOJIS.length], color: `hsl(${h % 360} 70% 55%)` };
}

/** One player inside a live contest (in memory; the database row is history_participants). */
class Participant {
  constructor({ id, name, team = null }) {
    this.id = id;                       // history_participants.participant_id
    this.name = name;
    this.team = team;                   // 1 | 2 in versus mode, null in test mode
    this.avatar = makeAvatar(id, name);

    this.score = 0;
    this.correctCount = 0;
    this.totalCorrectMs = 0;            // used as a tie-breaker (faster is better)
    this.answers = new Map();           // questionIndex -> { answer, answeredAt, timeMs, correct, points }

    this.socketId = null;
    this.connected = false;
    this.kicked = false;                // kicked by the organizer or left on their own
  }
}

module.exports = { Participant, makeAvatar };
