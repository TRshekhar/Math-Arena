import { contest } from '../../../content/contest.js';

const copy = contest.arena;

// Host controls while a question is open: pick the team that answered, mark right or wrong.
export default function MarkPanel({ names, tried, onMark, onSkip }) {
  return (
    <section className="rounded-md border border-line bg-surface p-4" aria-label={copy.markTitle}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-base font-extrabold uppercase tracking-[0.05em]">{copy.markTitle}</h2>
        <p className="text-sm text-muted">{copy.markHint}</p>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3 max-sm:grid-cols-1">
        {['blue', 'red'].map((team) => {
          const used = tried.includes(team);
          const color = team === 'blue' ? 'border-action' : 'border-rival';
          return (
            <div key={team} className={`rounded-md border-l-4 ${color} border-y border-r border-line p-3 ${used ? 'bg-alt' : ''}`}>
              <div className="mb-2 flex items-center justify-between">
                <span className="font-semibold">{names[team]}</span>
                {used && <span className="font-mono text-[10px] tracking-[0.14em] text-muted">{copy.locked.toUpperCase()}</span>}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" disabled={used} onClick={() => onMark(team, true)} className="rounded-xs bg-success px-3 py-2 text-sm font-semibold text-ink hover:bg-success-hover disabled:opacity-40">{copy.correct}</button>
                <button type="button" disabled={used} onClick={() => onMark(team, false)} className="rounded-xs border border-line bg-surface px-3 py-2 text-sm font-semibold text-danger hover:bg-danger-soft disabled:opacity-40">{copy.wrong}</button>
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-3">
        <button type="button" onClick={onSkip} className="text-sm font-semibold text-action underline-offset-2 hover:underline">{copy.skip}</button>
      </div>
    </section>
  );
}
