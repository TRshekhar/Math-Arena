import Button from '../../../components/ui/Button.jsx';
import { contest } from '../../../content/contest.js';
import { ROUTES } from '../../../config/routes';
import { clinchedTeam, decideWinner, winTarget } from '../../../arena/engine';

const copy = contest.arena.results;

function Column({ name, score, stats, tone, win }) {
  const bg = tone === 'blue' ? 'bg-action' : 'bg-rival';
  return (
    <div className={`${bg} rounded-md p-6 text-white ${win ? 'ring-4 ring-ink/15' : 'opacity-90'}`}>
      <div className="font-display text-xl font-extrabold uppercase tracking-[0.05em]">{name}</div>
      <div className="mt-2 font-mono text-6xl font-semibold leading-none tabular-nums">{score}</div>
      <dl className="mt-5 grid grid-cols-2 gap-3 border-t border-white/25 pt-4 text-sm">
        <div><dt className="font-mono text-[10px] tracking-[0.16em] opacity-80">{copy.correct.toUpperCase()}</dt><dd className="font-mono text-2xl font-semibold">{stats.correct}</dd></div>
        <div><dt className="font-mono text-[10px] tracking-[0.16em] opacity-80">{copy.wrong.toUpperCase()}</dt><dd className="font-mono text-2xl font-semibold">{stats.wrong}</dd></div>
      </dl>
    </div>
  );
}

export default function ResultsScene({ name, names, state, saveStatus, onRetry }) {
  const outcome = decideWinner(state.stats, state.scores);
  const target = winTarget(state.total);
  const clinched = clinchedTeam(state.stats, state.total);
  const headline = outcome === 'draw' ? copy.draw : copy.winner(names[outcome]);
  return (
    <div className="mx-auto flex min-h-screen w-full max-w-[960px] flex-col justify-center gap-8 px-4 py-10">
      <div>
        <div className="eyebrow">{copy.eyebrow}</div>
        <h1 className="mt-3 font-display text-5xl font-extrabold uppercase leading-none tracking-[0.02em] max-md:text-4xl">{headline}</h1>
        <p className="mt-3 text-muted">{name} · {outcome === 'draw' ? copy.drawNote : clinched ? copy.reached(target) : copy.mostCorrect}</p>
      </div>
      <div className="grid grid-cols-2 gap-4 max-md:grid-cols-1">
        <Column name={names.blue} score={state.scores.blue} stats={state.stats.blue} tone="blue" win={outcome === 'blue'} />
        <Column name={names.red} score={state.scores.red} stats={state.stats.red} tone="red" win={outcome === 'red'} />
      </div>
      {saveStatus && saveStatus !== 'idle' && saveStatus !== 'skipped' && (
        <p role="status" className={`text-sm ${saveStatus === 'error' ? 'text-danger' : 'text-muted'}`}>
          {saveStatus === 'saving' && copy.saving}
          {saveStatus === 'saved' && copy.saved}
          {saveStatus === 'error' && (
            <>
              {copy.saveError}{' '}
              <button type="button" onClick={onRetry} className="font-semibold underline">{copy.retry}</button>
            </>
          )}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <Button to={ROUTES.dashboard} variant="primary">{copy.again}</Button>
        <Button to={ROUTES.home} variant="ghost">{copy.home}</Button>
      </div>
    </div>
  );
}
