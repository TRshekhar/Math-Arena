import { sfx } from '../../../lib/sound';
import { LogoMark } from '../../../components/ui/Logo.jsx';
import { contest } from '../../../content/contest.js';
import { winTarget } from '../../../arena/engine';

const copy = contest.arena;

function TeamSide({ label, name, tone, align, members = [] }) {
  const right = align === 'right';
  return (
    <div className={`flex flex-col gap-3 ${right ? 'items-end text-right' : ''}`}>
      <div className={`font-mono text-[13px] font-semibold tracking-[0.2em] ${tone === 'blue' ? 'text-[#C7D4F5]' : 'text-[#F7CBD0]'}`}>{label}</div>
      <div className="max-w-full break-words font-display text-5xl font-extrabold uppercase leading-none tracking-[0.05em] md:text-6xl">{name}</div>
      <div className="h-[3px] w-16 bg-page" />
      {members.length > 0 && (
        <ul className={`m-0 mt-2 flex w-full max-w-[360px] list-none flex-col gap-2 p-0 ${right ? 'items-end' : ''}`}>
          {members.slice(0, 8).map((member, index) => (
            <li key={`${member}-${index}`} className={`flex w-full items-center gap-3 rounded-md border border-white/25 bg-white/10 py-1.5 pl-1.5 pr-4 ${right ? 'flex-row-reverse pl-4 pr-1.5' : ''}`}>
              <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xs bg-page font-mono text-xs font-semibold ${tone === 'blue' ? 'text-action' : 'text-rival'}`}>{member.slice(0, 2).toUpperCase()}</span>
              <span className="truncate font-semibold">{member}</span>
              {index === 0 && <span className="ml-auto font-mono text-[10px] tracking-[0.16em] opacity-80">{copy.captain}</span>}
            </li>
          ))}
          {members.length > 8 && <li className="text-sm opacity-80">+{members.length - 8}</li>}
        </ul>
      )}
    </div>
  );
}

// centerStart: the Start button sits under the VS tag on the tilted line (many-device welcome page).
export default function IntroScene({ name, total, seconds, names, onStart, starting, error, members, live, centerStart }) {
  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-page">
      <div className="absolute inset-0 bg-action [clip-path:polygon(0_0,54%_0,44%_100%,0_100%)]" />
      <div className="absolute inset-0 bg-rival [clip-path:polygon(55.4%_0,100%_0,100%_100%,45.4%_100%)]" />
      <div
        className="absolute inset-0 opacity-100"
        style={{ backgroundImage: 'repeating-linear-gradient(0deg, rgba(255,255,255,.045) 0 1px, transparent 1px 36px), repeating-linear-gradient(90deg, rgba(255,255,255,.045) 0 1px, transparent 1px 36px)' }}
      />

      <header className="relative z-10 flex justify-center px-4 pt-7">
        <div className="flex items-center gap-3.5 rounded-md border border-line bg-page py-2.5 pl-2.5 pr-6 text-ink">
          <LogoMark size={40} />
          <div>
            <div className="font-mono text-[11px] font-medium tracking-[0.16em] text-muted">{copy.kicker(total)}</div>
            <div className="font-display text-2xl font-extrabold uppercase leading-tight tracking-[0.05em]">{name}</div>
          </div>
        </div>
      </header>

      <div className="relative z-10 flex flex-1 items-center px-6 text-white md:px-[72px]">
        <div className="grid w-full grid-cols-[1fr_auto_1fr] items-center gap-6 max-md:grid-cols-1 max-md:gap-8">
          <TeamSide label={copy.team(1)} name={names.blue} tone="blue" members={members?.blue} />
          <div className="mx-auto flex flex-col items-center gap-5">
            <div className="grid h-28 w-28 place-items-center rounded-full bg-page font-display text-4xl font-extrabold tracking-[0.05em] text-ink shadow-[0_0_0_8px_rgba(250,249,246,.35)]">VS</div>
            {centerStart && (
              <>
                <button
                  type="button"
                  onClick={() => { sfx.play('start'); onStart(); }}
                  disabled={starting}
                  autoFocus
                  className="rounded-md border-2 border-page bg-ink px-9 py-4 font-display text-xl font-extrabold uppercase tracking-[0.1em] text-page shadow-[0_10px_28px_rgba(15,23,42,.35)] transition hover:scale-105 hover:bg-action active:scale-95 disabled:opacity-60"
                >
                  {starting ? '…' : copy.startButton}
                </button>
                {error && <p role="alert" className="rounded-xs bg-page px-3 py-1.5 text-center text-sm font-semibold text-danger">{error}</p>}
              </>
            )}
          </div>
          <TeamSide label={copy.team(2)} name={names.red} tone="red" align="right" members={members?.red} />
        </div>
      </div>

      <footer className="relative z-10 flex justify-center px-4 pb-7">
        {centerStart ? (
          <div className="rounded-md border border-line bg-page px-5 py-2 text-[13px] text-muted">{copy.rule(winTarget(total))}</div>
        ) : live ? (
          <div className="rounded-md border border-line bg-page px-6 py-3 text-ink">
            <div className="text-[17px] font-semibold">{copy.aboutToStart}</div>
          </div>
        ) : (
          <div className="flex items-center gap-4 rounded-md border border-line bg-page py-2.5 pl-2.5 pr-6 text-ink">
            <button
              type="button"
              onClick={() => { sfx.play('start'); onStart(); }}
              disabled={starting}
              autoFocus
              className="rounded-xs bg-ink px-6 py-3 font-semibold text-page transition-colors hover:bg-action disabled:opacity-60"
            >
              {starting ? '…' : copy.startButton}
            </button>
            <div>
              <div className="text-[17px] font-semibold">{error ? <span role="alert" className="text-danger">{error}</span> : copy.starting}</div>
              <div className="text-[13px] text-muted">{copy.perQuestion(seconds)} · {copy.rule(winTarget(total))}</div>
            </div>
          </div>
        )}
      </footer>
    </div>
  );
}
