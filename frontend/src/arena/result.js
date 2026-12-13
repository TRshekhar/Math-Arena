import { isLocalId } from '../services/localQuestions';
import { clinchedTeam, decideWinner } from './engine';

// The body for POST /api/contests/local-result, built from a finished single-device contest.
export function buildLocalResult({ title, names, questions, state, startedAt, endedEarly }) {
  const clinched = clinchedTeam(state.stats, state.total);
  const winner = decideWinner(state.stats, state.scores);
  const idAt = (index) => {
    const id = questions[index]?.id;
    return id === undefined || isLocalId(id) ? null : id; // device-only questions are not known to the server
  };
  return {
    title,
    contestType: 'versus',
    teamNames: [names.blue, names.red],
    startedAt: startedAt || new Date().toISOString(),
    endedAt: new Date().toISOString(),
    endedReason: clinched ? 'majority' : endedEarly ? 'ended_early' : 'completed',
    winner, // 'blue' (team 1), 'red' (team 2) or 'draw'
    winnerName: winner === 'draw' ? null : names[winner],
    scores: state.scores,
    stats: state.stats,
    questionCount: questions.length,
    questionIds: questions.map((_, index) => idAt(index)).filter((id) => id !== null),
    rounds: state.log.map((round) => ({
      position: round.index + 1,
      questionId: idAt(round.index),
      winner: round.winner,
      points: round.points,
      answers: round.answers,
    })),
  };
}
