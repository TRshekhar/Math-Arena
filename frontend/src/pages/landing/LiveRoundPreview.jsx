import { useEffect, useState } from 'react';
import { landing } from '../../content/landing.js';
import { useCountdown } from '../../hooks/useCountdown';
import { cn } from '../../utils/cn';

const round = landing.round;

// A small playable sample round. Real contests run in the Arena.
export default function LiveRoundPreview() {
  const { left, stop, reset } = useCountdown(round.seconds);
  const [choice, setChoice] = useState(null); // null = open, -1 = time ran out, else option index
  const locked = choice !== null;
  const low = left <= 5 && !locked;

  useEffect(() => {
    if (left === 0 && choice === null) {
      setChoice(-1);
      stop();
    }
  }, [left, choice, stop]);

  useEffect(() => {
    if (choice === null) return undefined;
    const id = setTimeout(() => {
      setChoice(null);
      reset();
    }, round.resetAfterMs);
    return () => clearTimeout(id);
  }, [choice, reset]);

  function answer(index) {
    if (locked) return;
    setChoice(index);
    stop();
  }

  const correct = choice === round.answerIndex;
  const answerLabel = round.options[round.answerIndex];
  let message = '';
  if (locked) {
    if (correct) {
      message = `${round.text.correct}  +${round.basePoints + left * round.bonusPerSecond} ${round.text.points}`;
    } else {
      const lead = choice === -1 ? round.text.timeUp : round.text.wrong;
      message = `${lead} ${round.text.answer} ${answerLabel}`;
    }
  }

  return (
    <div
      aria-label="Example live round"
      className="flex min-w-0 flex-col gap-4 rounded-lg border border-line bg-surface p-5 shadow-lift"
    >
      <div className="flex items-center justify-between gap-3">
        <span className="label-caps inline-flex items-center gap-2 text-success-ink">
          <span className="h-2 w-2 rounded-full bg-success" />
          {round.badge}
        </span>
        <span className={cn('font-mono text-lg font-semibold tabular-nums', low ? 'text-danger' : 'text-action')}>
          0:{String(left).padStart(2, '0')}
        </span>
      </div>

      <div className="h-1.5 overflow-hidden rounded-full bg-alt">
        <div
          className={cn('h-full rounded-full transition-[width] duration-1000 ease-linear', low ? 'bg-danger' : 'bg-action')}
          style={{ width: `${(left / round.seconds) * 100}%` }}
        />
      </div>

      <p className="font-display text-[1.3rem] font-extrabold leading-tight tracking-tight">{round.question}</p>

      <div className="grid gap-2.5">
        {round.options.map((label, index) => {
          const isAnswer = locked && index === round.answerIndex;
          const isWrong = locked && index === choice && index !== round.answerIndex;
          const dim = locked && !isAnswer && !isWrong;
          return (
            <button
              key={label}
              type="button"
              disabled={locked}
              onClick={() => answer(index)}
              className={cn(
                'flex w-full items-center gap-3 rounded-md border-[1.5px] px-3 py-2.5 text-left font-medium',
                isAnswer && 'border-success bg-success-soft',
                isWrong && 'border-danger bg-danger-soft',
                !isAnswer && !isWrong && 'border-line bg-surface',
                !locked && 'cursor-pointer hover:border-action',
                dim && 'opacity-55',
              )}
            >
              <span
                className={cn(
                  'grid h-7 w-7 shrink-0 place-items-center rounded-sm font-mono text-[0.8rem] font-semibold',
                  isAnswer ? 'bg-success text-ink' : isWrong ? 'bg-danger text-white' : 'bg-alt',
                )}
              >
                {'ABCD'[index]}
              </span>
              <span className="min-w-0 flex-1">{label}</span>
              <span aria-hidden="true" className={cn('w-5 text-center font-mono font-semibold', isAnswer ? 'text-success-ink' : 'text-danger')}>
                {isAnswer ? '✓' : isWrong ? '✕' : ''}
              </span>
            </button>
          );
        })}
      </div>

      <p aria-live="polite" className={cn('min-h-6 text-[0.95rem] font-semibold tabular-nums', correct ? 'text-success-ink' : 'text-danger')}>
        {message}
      </p>
    </div>
  );
}
