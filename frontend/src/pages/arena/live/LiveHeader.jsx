import { sfx } from '../../../lib/sound';
import { contest } from '../../../content/contest.js';
import { useRemaining } from '../../../arena/live/useRemaining';

const copy = contest.live;

// A team's score with a bar that fills toward the most points a team can earn.
function TeamBar({ name, score, tone, share, align }) {
  const fill = tone === 'blue' ? 'bg-action' : 'bg-rival';
  const right = align === 'right';
  return (
    <div className="min-w-0">
      <div className={`flex items-baseline justify-between gap-3 ${right ? 'flex-row-reverse' : ''}`}>
        <span className={`truncate font-display text-base font-extrabold uppercase tracking-[0.05em] ${tone === 'blue' ? 'text-action' : 'text-rival'}`}>{name}</span>
        <span className="font-mono text-3xl font-semibold leading-none tabular-nums">{score}</span>
      </div>
      <div className={`mt-2 flex h-3 overflow-hidden rounded-xs bg-[#D9DFE8] ${right ? 'justify-end' : ''}`} role="progressbar" aria-label={name} aria-valuenow={Math.round(share * 100)} aria-valuemin={0} aria-valuemax={100}>
        <div className={`${fill} h-full transition-[width] duration-700 ease-out`} style={{ width: `${Math.round(share * 100)}%` }} />
      </div>
    </div>
  );
}

// The round clock in the middle: smooth, with −5 and +5 for the organiser.
function Clock({ question, offset, running, paused, pausedLeft, onTime, onPause, canPause }) {
  const live = useRemaining(question?.endsAt, offset, !running || paused);
  const left = paused ? pausedLeft : live;
  const total = (question?.limitSeconds || 1) * 1000;
  const ratio = running ? Math.max(0, Math.min(1, left / total)) : 0;
  const R = 34;
  const C = 2 * Math.PI * R;
  const step = 'h-10 w-12 rounded-xs border border-line bg-alt font-mono text-sm font-semibold disabled:opacity-40';
  return (
    <div className="flex items-center gap-3">
      <button type="button" disabled={!running || paused} onClick={() => { sfx.play('tap'); onTime(-5); }} className={step} aria-label="Remove 5 seconds">{copy.minus}</button>
      <div className="relative h-[84px] w-[84px]">
        <svg viewBox="0 0 84 84" className="h-full w-full -rotate-90" aria-hidden="true">
          <circle cx="42" cy="42" r={R} fill="#fff" stroke="#D6DEE8" strokeWidth="6" />
          <circle cx="42" cy="42" r={R} fill="none" stroke={ratio < 0.25 ? '#B42318' : '#0F172A'} strokeWidth="6" strokeDasharray={C} strokeDashoffset={C * (1 - ratio)} />
        </svg>
        <div className="absolute inset-0 grid place-items-center text-center">
          <span className="font-mono text-3xl font-semibold leading-none tabular-nums">{running ? Math.ceil(left / 1000) : '–'}</span>
        </div>
      </div>
      <button type="button" disabled={!running || paused} onClick={() => { sfx.play('tap'); onTime(5); }} className={step} aria-label="Add 5 seconds">{copy.plus}</button>
      <button
        type="button"
        disabled={!canPause}
        onClick={() => { sfx.play(paused ? 'on' : 'off'); onPause(); }}
        className={`grid h-10 w-10 place-items-center rounded-full border text-white disabled:opacity-40 ${paused ? 'border-success bg-success' : 'border-ink bg-ink'}`}
        aria-label={paused ? contest.live.menu.resume : contest.live.menu.pause}
        title={paused ? contest.live.menu.resume : contest.live.menu.pause}
      >
        {paused ? (
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4l13 8-13 8z" /></svg>
        ) : (
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="5" y="4" width="5" height="16" rx="1" /><rect x="14" y="4" width="5" height="16" rx="1" /></svg>
        )}
      </button>
    </div>
  );
}

export default function LiveHeader({ names, scores, state, onTime, paused, onPause, versus = true }) {
  const max = Math.max(1, (state.total || 1) * 150); // 100 points plus up to 50 for speed, on every question
  const share = (n) => Math.min(1, n / max);
  // A test contest has no teams: only the clock.
  if (!versus) {
    return (
      <div className="flex justify-center">
        <Clock question={state.question} offset={state.offset} running={state.phase === 'question'} paused={paused} pausedLeft={state.pausedLeft} onTime={onTime} onPause={onPause} canPause={['countdown', 'question', 'review'].includes(state.phase)} />
      </div>
    );
  }
  return (
    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-4 max-md:grid-cols-1 lg:gap-8">
      <TeamBar name={names[0]} score={scores[1]} tone="blue" share={share(scores[1])} />
      <div className="justify-self-center max-md:order-first">
        <Clock question={state.question} offset={state.offset} running={state.phase === 'question'} paused={paused} pausedLeft={state.pausedLeft} onTime={onTime} onPause={onPause} canPause={['countdown', 'question', 'review'].includes(state.phase)} />
      </div>
      <TeamBar name={names[1]} score={scores[2]} tone="red" share={share(scores[2])} align="right" />
    </div>
  );
}
