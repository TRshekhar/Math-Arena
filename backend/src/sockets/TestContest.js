'use strict';

const { Contest } = require('./Contest');

/**
 * Test mode: one organizer, individual players, no teams.
 * Everything (join approval, kick, live answers, time changes, scoring, winner = top scorer)
 * is handled by the base class; this subclass only adds what the join form needs to know.
 */
class TestContest extends Contest {
  publicInfo() {
    return { ...super.publicInfo(), maxParticipants: this.settings.maxParticipants };
  }
}

module.exports = { TestContest };
