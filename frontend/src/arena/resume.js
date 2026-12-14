import { getScreen } from '../services/screen';
import { loadProgress } from '../utils/screenLocal';

/*
  For a single-screen contest that is already live on the server: where it stopped, so play can carry on.
  The server only knows the contest is live. How far it got is kept on this device (utils/screenLocal), so a
  contest opened on another device carries on from the first question.
*/
export async function loadResume(id) {
  const screen = await getScreen(id);
  if (!screen || screen.status !== 'live') return null;
  const saved = loadProgress(id);
  return {
    resume: {
      index: saved?.index ?? 0,
      scores: saved?.scores || { blue: 0, red: 0 },
      stats: saved?.stats || { blue: { correct: 0, wrong: 0 }, red: { correct: 0, wrong: 0 } },
    },
  };
}
