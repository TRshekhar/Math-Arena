import { useEffect } from 'react';
import { contest } from '../../../content/contest.js';

const copy = contest.live;
const KEYS = contest.questions.optionKeys;
const BUBBLE_MS = 3000;

// The name of the player who answered correctly: glass, rising and fading out in 3 seconds.
function Bubble({ bubble, onDone }) {
  useEffect(() => {
    const id = setTimeout(() => onDone(bubble.id), BUBBLE_MS);
    return () => clearTimeout(id);
  }, [bubble.id, onDone]);
  const edge = bubble.team === 2 ? 'border-rival/60 text-rival' : 'border-action/60 text-action';
  return (
    <span className={`bubble-float pointer-events-none absolute -top-3 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-full border bg-white/55 px-4 py-1.5 text-sm font-bold shadow-[0_8px_24px_rgba(15,23,42,.18)] backdrop-blur-md ${edge}`}>
      {bubble.name}
    </span>
  );
}

// Question number, the question, and its options. A correct answer locks the option in the team's colour.
export default function LiveQuestion({ state, reveal, onBubbleDone }) {
  const q = state.question;
  if (!q) return null;
  const isMcq = Boolean(q.options);
  const winner = state.answers.find((a) => a.correct);
  const entries = Array.isArray(q.options) ? q.options.map((text, i) => ['ABCD'.charAt(i), text]) : KEYS.filter((k) => q.options?.[k] !== undefined).map((k) => [k, q.options[k]]);

  return (
    <section className="flex min-h-0 flex-1 flex-col justify-center gap-4" aria-label={copy.questionLabel(q.number, q.total)}>
      <div className="flex flex-wrap items-center justify-center gap-2">
        <span className="rounded-xs bg-ink px-3 py-1 font-mono text-xs font-semibold tracking-[0.12em] text-white">{copy.questionOf(q.number, q.total)}</span>
        {[q.category, q.difficulty].filter(Boolean).map((chip) => (
          <span key={chip} className="rounded-xs bg-action-soft px-2.5 py-1 text-xs font-semibold text-action">{chip}</span>
        ))}
      </div>

      <div className="mx-auto w-full max-w-[980px] overflow-y-auto rounded-md border border-line border-t-[3px] border-t-action bg-surface px-6 py-5 text-center font-display text-2xl font-bold leading-snug xl:text-3xl">
        {q.text}
      </div>

      {isMcq ? (
        <div className="mx-auto grid w-full max-w-[980px] grid-cols-2 gap-3 max-md:grid-cols-1">
          {entries.map(([key, text]) => {
            const right = q.correctAnswer === key;
            const lockedBy = winner && winner.answer === key ? winner : null;
            const tone = lockedBy ? (lockedBy.team === 2 ? 'border-rival bg-rival text-white' : 'border-action bg-action text-white') : reveal && right ? 'border-success bg-success-soft' : 'border-line bg-surface';
            return (
              <div key={key} className={`relative flex min-h-[68px] items-center gap-3 rounded-md border-2 px-3 transition-colors duration-300 ${tone} ${reveal && !right && !lockedBy ? 'opacity-55' : ''}`}>
                <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xs font-mono text-lg font-semibold ${lockedBy ? 'bg-white text-ink' : reveal && right ? 'bg-success-ink text-white' : 'bg-alt'}`}>{key}</span>
                <span className="text-lg font-medium lg:text-xl">{text}</span>
                {lockedBy && state.bubbles.filter((b) => b.name === lockedBy.name).slice(-1).map((b) => <Bubble key={b.id} bubble={b} onDone={onBubbleDone} />)}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="relative mx-auto w-full max-w-[980px]">
          {winner && state.bubbles.slice(-1).map((b) => <Bubble key={b.id} bubble={b} onDone={onBubbleDone} />)}
          {reveal && (
            <p className="rounded-md border-2 border-success bg-success-soft px-5 py-3.5 text-center text-xl">
              <span className="mr-3 font-mono text-xs font-semibold tracking-[0.14em] text-success-ink">{copy.answer}</span>
              <strong>{q.correctAnswer}</strong>
            </p>
          )}
          {!reveal && <p className="text-center text-sm text-muted">{copy.writtenHint(state.answers.length)}</p>}
        </div>
      )}
    </section>
  );
}
