import { getScreen } from '../services/screen';
import { listAnswers } from '../services/history';

// For a single-screen contest that is already live on the server: where it stopped, so play can carry on.
export async function loadResume(id) {
  const screen = await getScreen(id);
  if (!screen || screen.status !== 'live') return null;
  const answers = await listAnswers(id);
  const player = (team) => (screen.participants || []).find((p) => p.team === team);
  const stats = (team) => ({
    correct: answers.filter((a) => a.team === team && a.correct).length,
    wrong: answers.filter((a) => a.team === team && a.answer != null && !a.correct).length,
  });
  return {
    ids: { blue: player(1)?.id, red: player(2)?.id },
    resume: {
      index: screen.progress?.questionsDone ?? 0,
      scores: { blue: player(1)?.score || 0, red: player(2)?.score || 0 },
      stats: { blue: stats(1), red: stats(2) },
    },
  };
}
