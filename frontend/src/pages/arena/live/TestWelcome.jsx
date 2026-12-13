import { LogoMark } from '../../../components/ui/Logo.jsx';
import Button from '../../../components/ui/Button.jsx';
import { contest } from '../../../content/contest.js';
import { useState } from 'react';
import { useAccountPrefs } from '../../../hooks/useAccountPrefs';
import Person from './Person.jsx';

const copy = contest.live.testWelcome;

const MAX_SEATS = 60;
const MIN_SEATS = 12;

// Welcome page of a test contest: the contest name on top, everybody who joined sitting in rows looking at their phones,
// and the contestants' names in a scrollable list below. The organiser starts the contest from here.
const DEFAULTS = { timing: 'total', minutes: '30', seconds: '30' };

export default function TestWelcome({ name, total, participants = [], onStart, starting, error, live, perQuestionSeconds }) {
  const [prefs, updatePrefs] = useAccountPrefs();
  const [timer, setTimer] = useState(() => ({ ...DEFAULTS, seconds: String(perQuestionSeconds || DEFAULTS.seconds), ...(prefs.remember && prefs.testTimer ? prefs.testTimer : {}) }));
  const [timerError, setTimerError] = useState('');
  const showMinutes = timer.timing !== 'perQuestion';
  const showSeconds = timer.timing !== 'total';
  // Checks the timer, then starts the test with it.
  const begin = () => {
    const minutes = Number(timer.minutes);
    const seconds = Number(timer.seconds);
    if (showMinutes && !(Number.isInteger(minutes) && minutes >= 1 && minutes <= 240)) return setTimerError(copy.timer.invalidMinutes);
    if (showSeconds && !(Number.isInteger(seconds) && seconds >= 5 && seconds <= 600)) return setTimerError(copy.timer.invalidSeconds);
    setTimerError('');
    if (prefs.remember) updatePrefs({ testTimer: { timing: timer.timing, minutes: timer.minutes, seconds: timer.seconds } });
    onStart({
      timing: timer.timing,
      ...(showMinutes ? { totalSeconds: minutes * 60 } : {}),
      ...(showSeconds ? { questionSeconds: seconds } : {}),
    });
  };
  const seats = Math.min(MAX_SEATS, Math.max(MIN_SEATS, participants.length));
  const extra = Math.max(0, participants.length - MAX_SEATS);
  return (
    <div className="flex min-h-dvh flex-col bg-page">
      <header className="flex flex-col items-center gap-2 px-4 pb-2 pt-7 text-center">
        <div className="flex items-center gap-3">
          <LogoMark size={36} />
          <span className="font-mono text-[12px] font-medium tracking-[0.18em] text-muted">{copy.kicker(total)}</span>
        </div>
        <h1 className="m-0 max-w-[900px] break-words font-display text-3xl font-extrabold uppercase leading-tight tracking-[0.04em] md:text-5xl">{name}</h1>
      </header>

      <main className="flex flex-1 flex-col items-center justify-center px-4 py-5">
        <div className="w-full max-w-[860px] rounded-lg border border-line bg-alt px-4 py-5 md:px-8">
          <ul
            aria-label={copy.seats}
            className="m-0 grid list-none grid-cols-4 gap-x-3 gap-y-4 p-0 sm:grid-cols-6 md:grid-cols-7 md:gap-x-4"
          >
            {Array.from({ length: seats }, (_, i) => (
              <li key={i} className="mx-auto w-full max-w-[100px]">
                <Person seed={i + 1} empty={i >= participants.length} />
              </li>
            ))}
          </ul>
          {extra > 0 && <p className="mb-0 mt-3 text-center text-sm text-muted">{copy.more(extra)}</p>}
        </div>
      </main>

      <section aria-label={copy.contestants} className="mx-auto flex w-full max-w-[860px] flex-col gap-2 px-4 pb-3">
        <div className="flex items-baseline justify-between">
          <h2 className="m-0 font-mono text-[12px] font-semibold tracking-[0.16em] text-muted">{copy.contestants.toUpperCase()}</h2>
          <span className="font-mono text-sm tabular-nums text-muted">{participants.length}</span>
        </div>
        {participants.length === 0 ? (
          <p className="m-0 rounded-md border border-dashed border-line px-4 py-5 text-center text-muted">{copy.empty}</p>
        ) : (
          <ul className="m-0 flex max-h-[132px] list-none flex-wrap gap-2 overflow-y-auto rounded-md border border-line bg-surface p-3">
            {participants.map((p, i) => (
              <li key={p.id ?? `${p.name}-${i}`} className="flex items-center gap-2 rounded-md bg-alt py-1 pl-1 pr-3">
                <span className="grid h-7 w-7 place-items-center rounded-xs bg-action font-mono text-[11px] font-semibold text-white">{String(p.name || '?').slice(0, 2).toUpperCase()}</span>
                <span className="max-w-[160px] truncate font-semibold">{p.name}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {!live && (
        <section aria-label={copy.timer.title} className="mx-auto flex w-full max-w-[860px] flex-col gap-3 px-4 pb-3">
          <div role="radiogroup" aria-label={copy.timer.title} className="flex flex-wrap items-center justify-center gap-2">
            {copy.timer.modes.map((mode) => (
              <button
                key={mode.key}
                type="button"
                role="radio"
                aria-checked={timer.timing === mode.key}
                title={mode.hint}
                onClick={() => setTimer((t) => ({ ...t, timing: mode.key }))}
                className={`cursor-pointer rounded-md border-[1.5px] px-4 py-2 text-sm font-semibold ${timer.timing === mode.key ? 'border-action bg-action text-white' : 'border-line bg-surface hover:bg-alt'}`}
              >
                {mode.label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-end justify-center gap-4">
            {showMinutes && (
              <label className="flex flex-col gap-1 text-sm font-semibold">
                {copy.timer.minutes}
                <input type="number" inputMode="numeric" min="1" max="240" value={timer.minutes} onChange={(e) => setTimer((t) => ({ ...t, minutes: e.target.value }))} className="h-11 w-40 rounded-md border-[1.5px] border-line bg-surface px-3 font-mono text-base" />
              </label>
            )}
            {showSeconds && (
              <label className="flex flex-col gap-1 text-sm font-semibold">
                {copy.timer.seconds}
                <input type="number" inputMode="numeric" min="5" max="600" value={timer.seconds} onChange={(e) => setTimer((t) => ({ ...t, seconds: e.target.value }))} className="h-11 w-40 rounded-md border-[1.5px] border-line bg-surface px-3 font-mono text-base" />
              </label>
            )}
          </div>
          {timerError && <p role="alert" className="m-0 text-center text-sm font-semibold text-danger">{timerError}</p>}
        </section>
      )}

      <footer className="flex flex-col items-center gap-2 px-4 pb-7 pt-2">
        {error && <p role="alert" className="m-0 text-sm font-semibold text-danger">{error}</p>}
        {live ? (
          <p className="m-0 font-mono text-sm tracking-[0.14em] text-muted">{copy.starting}</p>
        ) : (
          <Button sound="start" onClick={begin} disabled={starting || participants.length === 0} className="min-w-[220px] px-10 py-3.5 text-lg">
            {starting ? copy.starting : copy.start}
          </Button>
        )}
        {!live && participants.length === 0 && <p className="m-0 text-sm text-muted">{copy.needOne}</p>}
      </footer>
    </div>
  );
}
