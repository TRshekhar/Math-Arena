import { useEffect, useState } from 'react';
import { sfx } from '../../../lib/sound';
import { contest } from '../../../content/contest.js';
import { useRemaining } from '../../../arena/live/useRemaining';

const copy = contest.live;
const t = contest.live.test;
const KEYS = contest.questions.optionKeys;

const QMIN = 5; // QUESTION_TIME_MIN_SECONDS and QUESTION_TIME_MAX_SECONDS on the server
const QMAX = 600;

export const stepFor = (timing) => (timing === 'perQuestion' ? 5 : 30);

function clock(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const two = (n) => String(n).padStart(2, '0');
  return h ? `${h}:${two(m)}:${two(s)}` : `${two(m)}:${two(s)}`;
}

// The test clock in the middle with the time buttons and pause. Whole-test time ticks down smoothly;
// with a per-question timer only, it shows the time each question gets.
export function TestClock({ test, offset, paused, pausedLeft, onTime, onPause }) {
  const [note, setNote] = useState('');
  const hasTotal = test.timing !== 'perQuestion';
  const live = useRemaining(hasTotal ? test.totalEndsAt : null, offset, paused);
  const left = paused ? pausedLeft : live;
  const step = stepFor(test.timing);
  const total = Math.max((test.totalSeconds || 0) * 1000, left, 1);
  const ratio = hasTotal ? Math.max(0, Math.min(1, left / total)) : 1;
  const R = 40;
  const C = 2 * Math.PI * R;
  const btn = 'h-10 min-w-14 rounded-xs border border-line bg-alt px-2 font-mono text-sm font-semibold disabled:opacity-40';
  const qStep = t.perQuestionStep;
  const changeQuestionTime = async (delta) => {
    sfx.play('tap');
    setNote('');
    try {
      await onTime(delta, 'question');
    } catch (error) {
      setNote(error?.code === 'TARGET_UNSUPPORTED' ? t.perQuestionUnsupported : t.perQuestionFailed);
    }
  };
  const mode = test.timing === 'perQuestion' ? t.modePerQuestion : test.timing === 'both' ? t.modeBoth : t.modeTotal;
  return (
    <div className="flex flex-col items-center gap-1">
      <span className="font-mono text-[11px] font-semibold tracking-[0.16em] text-muted">{mode}</span>
      <div className="flex items-center gap-3">
        <button type="button" disabled={paused} onClick={() => { sfx.play('tap'); onTime(-step); }} className={btn} aria-label={t.minus(step)}>{t.minus(step)}</button>
        <div className="relative h-[100px] w-[100px]">
          <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90" aria-hidden="true">
            <circle cx="50" cy="50" r={R} fill="#fff" stroke="#D6DEE8" strokeWidth="7" />
            <circle cx="50" cy="50" r={R} fill="none" stroke={hasTotal && ratio < 0.1 ? '#B42318' : '#0F172A'} strokeWidth="7" strokeDasharray={C} strokeDashoffset={C * (1 - ratio)} />
          </svg>
          <div className="absolute inset-0 grid place-items-center text-center" role="timer" aria-live="off">
            <span className="font-mono text-xl font-semibold leading-none tabular-nums">{hasTotal ? clock(left) : `${test.questionSeconds ?? '–'} s`}</span>
          </div>
        </div>
        <button type="button" disabled={paused} onClick={() => { sfx.play('tap'); onTime(step); }} className={btn} aria-label={t.plus(step)}>{t.plus(step)}</button>
        <button
          type="button"
          onClick={() => { sfx.play(paused ? 'on' : 'off'); onPause(); }}
          className={`grid h-10 w-10 place-items-center rounded-full border text-white ${paused ? 'border-success bg-success' : 'border-ink bg-ink'}`}
          aria-label={paused ? copy.menu.resume : copy.menu.pause}
          title={paused ? copy.menu.resume : copy.menu.pause}
        >
          {paused ? (
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4l13 8-13 8z" /></svg>
          ) : (
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="5" y="4" width="5" height="16" rx="1" /><rect x="14" y="4" width="5" height="16" rx="1" /></svg>
          )}
        </button>
      </div>
      {test.timing === 'both' && (
        <div className="mt-1 flex items-center gap-2" role="group" aria-label={t.perQuestionLabel}>
          <span className="font-mono text-[11px] font-semibold tracking-[0.16em] text-muted">{t.perQuestionLabel}</span>
          <button type="button" disabled={paused || (test.questionSeconds ?? 0) - qStep < QMIN} onClick={() => changeQuestionTime(-qStep)} className={`${btn} h-8`} aria-label={`${t.perQuestionLabel} ${t.minus(qStep)}`}>{t.minus(qStep)}</button>
          <span className="min-w-14 text-center font-mono text-sm font-semibold tabular-nums" aria-live="polite">{test.questionSeconds ?? '–'} s</span>
          <button type="button" disabled={paused || (test.questionSeconds ?? 0) + qStep > QMAX} onClick={() => changeQuestionTime(qStep)} className={`${btn} h-8`} aria-label={`${t.perQuestionLabel} ${t.plus(qStep)}`}>{t.plus(qStep)}</button>
        </div>
      )}
      {note && <span role="status" className="max-w-xs text-center text-xs font-semibold text-warn">{note}</span>}
      <span className="hidden text-xs text-muted lg:block">{t.keys}</span>
    </div>
  );
}

// +/- on the keyboard change the time, like the buttons. Ignored while typing, with a dialog open, or with Ctrl/Cmd held (browser zoom).
export function useTimeKeys(active, onTime, step) {
  useEffect(() => {
    if (!active) return undefined;
    const down = (event) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
      const el = event.target;
      if (el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName))) return;
      if (document.querySelector('dialog[open]')) return;
      const plus = event.key === '+' || event.key === '=' || event.code === 'NumpadAdd';
      const minus = event.key === '-' || event.key === '_' || event.code === 'NumpadSubtract';
      if (!plus && !minus) return;
      event.preventDefault();
      sfx.play('tap');
      onTime(plus ? step : -step);
    };
    window.addEventListener('keydown', down);
    return () => window.removeEventListener('keydown', down);
  }, [active, onTime, step]);
}

// The organiser looks through the questions here (their own view; contestants move on their own).
export function TestQuestion({ test, reports, at = 0, onAt }) {
  const setAt = onAt;
  const [showReports, setShowReports] = useState(false);
  const questions = test.questions;
  const q = questions[Math.min(at, questions.length - 1)];
  if (!q) return <p className="m-auto text-muted">{t.noQuestions}</p>;
  const entries = Array.isArray(q.options) ? q.options.map((text, i) => ['ABCD'.charAt(i), text]) : q.options ? KEYS.filter((k) => q.options[k] !== undefined).map((k) => [k, q.options[k]]) : null;
  const mine = reports.filter((r) => r.questionIndex === q.index);
  const arrow = 'grid h-11 w-11 shrink-0 place-items-center rounded-full border border-line bg-surface text-lg font-semibold hover:bg-alt disabled:opacity-35';

  return (
    <section className="flex min-h-0 flex-1 flex-col justify-center gap-3" aria-label={copy.questionLabel(q.number, questions.length)}>
      <div className="flex flex-wrap items-center justify-center gap-2">
        <button type="button" className={arrow} disabled={at <= 0} onClick={() => setAt(at - 1)} aria-label={t.prev}>‹</button>
        <span className="rounded-xs bg-ink px-3 py-1 font-mono text-xs font-semibold tracking-[0.12em] text-white">{t.questionOf(q.number, questions.length)}</span>
        {[q.category, q.difficulty].filter(Boolean).map((chip) => (
          <span key={chip} className="rounded-xs bg-action-soft px-2.5 py-1 text-xs font-semibold text-action">{chip}</span>
        ))}
        {mine.length > 0 && (
          <button type="button" onClick={() => setShowReports((v) => !v)} aria-expanded={showReports} className="rounded-xs bg-warn-soft px-2.5 py-1 text-xs font-semibold text-warn">{t.reports(mine.length)}</button>
        )}
        <button type="button" className={arrow} disabled={at >= questions.length - 1} onClick={() => setAt(at + 1)} aria-label={t.next}>›</button>
      </div>

      {showReports && mine.length > 0 && (
        <ul aria-label={t.reportTitle} className="mx-auto m-0 flex w-full max-w-[980px] list-none flex-col gap-1.5 rounded-md border border-line bg-warn-soft p-3 text-sm">
          {mine.map((r, i) => (
            <li key={r.id ?? i}><strong>{r.name}</strong>: {r.reason}{r.message ? ` — ${r.message}` : ''}</li>
          ))}
        </ul>
      )}

      <div className="mx-auto max-h-[28vh] w-full max-w-[980px] overflow-y-auto rounded-md border border-line border-t-[3px] border-t-action bg-surface px-6 py-4 text-center font-display text-xl font-bold leading-snug lg:text-2xl">{q.text}</div>

      {entries ? (
        <div className="mx-auto grid w-full max-w-[980px] grid-cols-2 gap-2.5 max-md:grid-cols-1">
          {entries.map(([key, text]) => {
            const right = q.correctAnswer === key;
            return (
              <div key={key} className={`flex min-h-[56px] items-center gap-3 rounded-md border-2 px-3 ${right ? 'border-success bg-success-soft' : 'border-line bg-surface'}`}>
                <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xs font-mono text-base font-semibold ${right ? 'bg-success-ink text-white' : 'bg-alt'}`}>{key}</span>
                <span className="text-base font-medium lg:text-lg">{text}</span>
              </div>
            );
          })}
        </div>
      ) : (
        <p className="mx-auto w-full max-w-[980px] rounded-md border-2 border-success bg-success-soft px-5 py-3 text-center text-lg">
          <span className="mr-3 font-mono text-xs font-semibold tracking-[0.14em] text-success-ink">{t.right.toUpperCase()}</span>
          <strong>{q.correctAnswer}</strong>
        </p>
      )}
    </section>
  );
}
