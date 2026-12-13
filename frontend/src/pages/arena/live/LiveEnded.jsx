import Button from '../../../components/ui/Button.jsx';
import { contest } from '../../../content/contest.js';
import { ROUTES } from '../../../config/routes';

const copy = contest.live.ended;

// The end of the contest: the winner, both scores, and (for a draw) the option of a super over.
export default function LiveEnded({ ended, names, scores, onSuperOver, notice, versus = true, contestants = 0, contestId }) {
  // Use the server's verdict when it sends one, otherwise compare the two scores.
  const given = ended?.results?.winner;
  const byScore = scores[1] === scores[2] ? null : { team: scores[1] > scores[2] ? 1 : 2 };
  const winner = given && given.type !== 'draw' ? given : given ? null : byScore;
  const draw = !winner;
  // A super over only makes sense when the battle was played to the end, not when it was closed early.
  const early = /organi|abandon|timeout|ended_by|empty|closed/i.test(String(ended?.reason || ''));
  const headline = draw ? (early ? copy.endedEarly : copy.draw) : copy.wins(winner.name || names[(winner.team || 1) - 1]);
  const resultsUrl = ended?.resultsUrl;
  // A test contest has no teams, no winner and no super over: only how it ended and the results link.
  if (!versus) {
    const reason = String(ended?.reason || '');
    const title = reason === 'time_up' ? copy.testTimeUp : reason === 'all_finished' ? copy.testAllFinished : copy.testEnded;
    return (
      <div className="mx-auto flex min-h-screen w-full max-w-[960px] flex-col justify-center gap-8 px-4 py-10">
        <div>
          <div className="eyebrow">{copy.testEyebrow}</div>
          <h1 className="mt-3 font-display text-5xl font-extrabold uppercase leading-none tracking-[0.02em] max-md:text-4xl">{title}</h1>
          <p className="mt-3 text-lg text-muted">{copy.testContestants(contestants)}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          {contestId && <Button to={ROUTES.historyItem(contestId)} variant="primary">{copy.analysis}</Button>}
          {resultsUrl && <Button href={resultsUrl} variant={contestId ? 'ghost' : 'primary'}>{copy.results}</Button>}
          <Button to={ROUTES.dashboard} variant="ghost">{copy.done}</Button>
          <Button to={ROUTES.home} variant="ghost">{copy.home}</Button>
        </div>
      </div>
    );
  }
  return (
    <div className="mx-auto flex min-h-screen w-full max-w-[960px] flex-col justify-center gap-8 px-4 py-10">
      <div>
        <div className="eyebrow">{copy.eyebrow}</div>
        <h1 className="mt-3 font-display text-5xl font-extrabold uppercase leading-none tracking-[0.02em] max-md:text-4xl">{headline}</h1>
      </div>
      <div className="grid grid-cols-2 gap-4 max-md:grid-cols-1">
        {[1, 2].map((team) => (
          <div key={team} className={`${team === 1 ? 'bg-action' : 'bg-rival'} rounded-md p-6 text-white`}>
            <div className="font-display text-xl font-extrabold uppercase tracking-[0.05em]">{names[team - 1]}</div>
            <div className="mt-2 font-mono text-6xl font-semibold leading-none tabular-nums">{scores[team]}</div>
          </div>
        ))}
      </div>
      {draw && !early && (
        <div className="rounded-md border border-line bg-surface p-5">
          <h2 className="text-lg">{copy.superTitle}</h2>
          <p className="mt-1 text-muted">{copy.superText}</p>
          <div className="mt-4"><Button sound="start" variant="success" onClick={onSuperOver}>{copy.superButton}</Button></div>
        </div>
      )}
      {notice && <p role="alert" className="text-sm text-danger">{notice}</p>}
      <div className="flex flex-wrap gap-3">
        {resultsUrl && <Button href={resultsUrl} variant="primary">{copy.results}</Button>}
        <Button to={ROUTES.dashboard} variant={resultsUrl ? 'ghost' : 'primary'}>{copy.done}</Button>
        <Button to={ROUTES.home} variant="ghost">{copy.home}</Button>
      </div>
    </div>
  );
}
