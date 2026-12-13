import { useState } from 'react';
import { contest } from '../../../content/contest.js';
import Keyboard from './Keyboard.jsx';

const copy = contest.arena;
const KEYS = contest.questions.optionKeys;
const MAX_TEXT = 80;

/*
  One team's answer area, on its own side of the screen.
  answer : what this team locked in (null until then)
  reveal : the question is over, show right and wrong
  Taps react on pointer-down so both teams can answer at the very same moment (multi-touch).
*/
export default function TeamPad({ team, name, question, answer, open, reveal, onAnswer }) {
  const [text, setText] = useState('');
  const isMcq = question.questionType !== 'subjective';
  const locked = answer !== null;
  const canAct = open && !locked;
  const blue = team === 'blue';
  const band = blue ? 'bg-action' : 'bg-rival';
  const border = blue ? 'border-action' : 'border-rival';

  let status = copy.yourTurn;
  if (locked && open) status = copy.locked;
  if (reveal) status = locked ? copy.locked : copy.noAnswer;

  const press = (fn) => ({
    onPointerDown: (e) => { e.preventDefault(); if (canAct) fn(); },
    onClick: (e) => { if (e.detail === 0 && canAct) fn(); },
  });

  return (
    <section className={`flex min-h-0 flex-col overflow-hidden rounded-md border-2 ${border} bg-surface`} aria-label={name}>
      <div className={`${band} flex items-center justify-between gap-2 px-4 py-2 text-white`}>
        <div className="truncate font-display text-base font-extrabold uppercase tracking-[0.05em]">{name}</div>
        <div className="font-mono text-[10px] font-semibold tracking-[0.16em] opacity-90">{status.toUpperCase()}</div>
      </div>

      {isMcq ? (
        <div className="grid min-h-0 flex-1 grid-rows-4 gap-2 p-3 max-lg:min-h-[300px]">
          {KEYS.map((key) => {
            const right = reveal && question.correctAnswer === key;
            const picked = answer === key;
            const wrong = reveal && picked && !right;
            const tone = right
              ? 'border-success bg-success-soft'
              : wrong
                ? 'border-danger bg-danger-soft'
                : picked
                  ? `${border} ${blue ? 'bg-action-soft' : 'bg-rival-soft'}`
                  : 'border-line bg-surface';
            return (
              <button
                key={key}
                type="button"
                disabled={!canAct}
                {...press(() => onAnswer(team, key))}
                className={`flex touch-none select-none items-center gap-3 rounded-md border-[1.5px] px-3 text-left transition-colors enabled:active:bg-alt ${tone} ${reveal && !right && !picked ? 'opacity-55' : ''}`}
              >
                <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xs font-mono text-lg font-semibold ${right ? 'bg-success-ink text-white' : picked ? `${band} text-white` : 'bg-alt'}`}>{key}</span>
                <span className="text-lg font-medium leading-tight lg:text-xl">{question.options?.[key]}</span>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col gap-2 p-3 max-lg:min-h-[360px]">
          <div
            className={`flex h-14 shrink-0 items-center overflow-hidden rounded-md border-2 bg-page px-4 text-xl font-medium ${canAct ? border : 'border-line'} ${locked && !reveal ? 'opacity-70' : ''}`}
            aria-live="off"
          >
            <span className="truncate">{locked ? answer : text}</span>
            {canAct && <span className={`ml-0.5 inline-block h-6 w-0.5 animate-pulse ${band}`} />}
            {!locked && !text && <span className="text-muted">{copy.typeHere}</span>}
          </div>
          <Keyboard
            tone={team}
            disabled={!canAct}
            onChar={(ch) => setText((t) => (t.length < MAX_TEXT ? t + ch : t))}
            onBackspace={() => setText((t) => t.slice(0, -1))}
            onSubmit={() => text.trim() && onAnswer(team, text.trim())}
          />
        </div>
      )}
    </section>
  );
}
