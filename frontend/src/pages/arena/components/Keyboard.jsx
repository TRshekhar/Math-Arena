import { contest } from '../../../content/contest.js';

const copy = contest.arena;
const ROWS = ['1234567890', 'qwertyuiop', 'asdfghjkl', 'zxcvbnm'];

/*
  On-screen keyboard for written answers. The system keyboard cannot be used by two people at once,
  so each side has its own. Keys react on pointer-down, so both sides can type at the same moment.
*/
function Key({ children, onPress, disabled, className = '', label }) {
  return (
    <button
      type="button"
      disabled={disabled}
      aria-label={label}
      onPointerDown={(e) => { e.preventDefault(); if (!disabled) onPress(); }}
      onClick={(e) => { if (e.detail === 0 && !disabled) onPress(); }} // keyboard users
      className={`flex touch-none select-none items-center justify-center rounded-xs border border-line bg-surface text-lg font-medium uppercase shadow-[0_1px_0_#CBD5E1] active:translate-y-px active:bg-alt disabled:opacity-40 ${className}`}
    >
      {children}
    </button>
  );
}

export default function Keyboard({ tone, disabled, onChar, onBackspace, onSubmit }) {
  const submit = tone === 'blue' ? '!bg-action !text-white !border-action' : '!bg-rival !text-white !border-rival';
  return (
    <div className="grid min-h-0 flex-1 grid-rows-5 gap-1.5" role="group" aria-label="On-screen keyboard">
      {ROWS.map((row, i) => (
        <div key={row} className="flex min-h-0 gap-1.5">
          {[...row].map((ch) => <Key key={ch} disabled={disabled} onPress={() => onChar(ch)} className="flex-1">{ch}</Key>)}
          {i === 3 && <Key disabled={disabled} onPress={onBackspace} label="Delete" className="flex-[1.6]">⌫</Key>}
        </div>
      ))}
      <div className="flex min-h-0 gap-1.5">
        <Key disabled={disabled} onPress={() => onChar('-')} className="flex-1">-</Key>
        <Key disabled={disabled} onPress={() => onChar(' ')} label="Space" className="flex-[4] normal-case text-sm text-muted">{copy.space}</Key>
        <Key disabled={disabled} onPress={() => onChar('.')} className="flex-1">.</Key>
        <Key disabled={disabled} onPress={onSubmit} className={`flex-[2.2] !normal-case font-semibold ${submit}`}>{copy.submit}</Key>
      </div>
    </div>
  );
}
