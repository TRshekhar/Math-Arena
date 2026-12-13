import { contest } from '../../../content/contest.js';
import { winTarget } from '../../../arena/engine';

const copy = contest.arena;

function TeamBlock({ name, score, tone, align, pop, correct, target }) {
  const colors = tone === 'blue' ? 'bg-action' : 'bg-rival';
  const right = align === 'right';
  return (
    <div className={`${colors} flex min-w-0 items-center justify-between gap-3 rounded-md px-4 py-2 text-white ${right ? 'flex-row-reverse' : ''}`}>
      <div className={`min-w-0 ${right ? 'text-right' : ''}`}>
        <div className="truncate font-display text-base font-extrabold uppercase tracking-[0.05em]">{name}</div>
        <div className="flex h-5 items-center gap-2 text-xs">
          <span className="font-mono tracking-[0.06em] opacity-90">{copy.correctOf(correct, target)}</span>
          {pop && <span className={`hidden rounded-xs bg-white px-2 font-semibold sm:inline ${tone === 'blue' ? 'text-action' : 'text-rival'}`}>{pop}</span>}
        </div>
      </div>
      <div className="font-mono text-4xl font-semibold leading-none tabular-nums">{score}</div>
    </div>
  );
}

// Sticky top bar: question number, both scores, the clock with host time controls, and the menu.
export default function Scoreboard({ state, names, secondsLabel, onTime, onMenu, canAdjust }) {
  const target = winTarget(state.total);
  const pop = state.pop ? copy.points(state.pop.points) : '';
  const step = 'h-9 w-9 rounded-xs border border-line bg-alt font-mono text-sm font-semibold disabled:opacity-40';
  return (
    <div className="grid grid-cols-[1fr_auto_1fr] items-stretch gap-2 lg:grid-cols-[84px_1fr_200px_1fr_72px] lg:gap-3">
      <div className="hidden rounded-md border border-line bg-surface px-3 py-1.5 text-center lg:block">
        <div className="font-mono text-[10px] font-medium tracking-[0.16em] text-muted">{copy.question.toUpperCase()}</div>
        <div className="font-mono text-2xl font-semibold leading-tight">{state.index + 1}<span className="text-base text-muted">/{state.total}</span></div>
      </div>

      <TeamBlock name={names.blue} score={state.scores.blue} tone="blue" correct={state.stats.blue.correct} target={target} pop={state.winner === 'blue' ? pop : ''} />

      <div className="flex items-center justify-center gap-2 rounded-md border border-line bg-surface px-2 py-1.5">
        <button type="button" disabled={!canAdjust} onClick={() => onTime(-5)} className={step} aria-label="Remove 5 seconds">{copy.minus}</button>
        <div className="min-w-14 text-center">
          <div className="font-mono text-3xl font-semibold leading-none tabular-nums">{state.phase === 'question' ? state.secondsLeft : '—'}</div>
          <div className="mt-0.5 font-mono text-[9px] tracking-[0.14em] text-muted">{secondsLabel}</div>
        </div>
        <button type="button" disabled={!canAdjust} onClick={() => onTime(5)} className={step} aria-label="Add 5 seconds">{copy.plus}</button>
      </div>

      <TeamBlock name={names.red} score={state.scores.red} tone="red" align="right" correct={state.stats.red.correct} target={target} pop={state.winner === 'red' ? pop : ''} />

      <button type="button" onClick={onMenu} className="hidden items-center justify-center rounded-md bg-ink font-mono text-sm font-semibold text-white lg:flex">{copy.pause.toUpperCase()}</button>

      <div className="col-span-3 flex items-center justify-between lg:hidden">
        <span className="font-mono text-xs font-semibold tracking-[0.1em] text-muted">{copy.question.toUpperCase()} {state.index + 1}/{state.total}</span>
        <button type="button" onClick={onMenu} className="rounded-xs bg-ink px-3 py-1 font-mono text-xs font-semibold text-white">{copy.pause.toUpperCase()}</button>
      </div>
    </div>
  );
}
