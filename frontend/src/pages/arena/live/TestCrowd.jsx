import { useState } from 'react';
import { contest } from '../../../content/contest.js';
import Person from './Person.jsx';

const copy = contest.live.test;

// One virtual contestant per joined player, all looking at their phones.
// Hover (or focus, or tap) shows the contestant's name and how many questions they have attempted.
export default function TestCrowd({ participants, progress, total }) {
  const [tip, setTip] = useState(null); // { id, x, y }

  const info = (p) => {
    const got = progress[p.id] || {};
    const attempted = got.attempted ?? p.attempted ?? 0;
    return { attempted, finished: Boolean(got.finished ?? p.finished), total: got.total || total };
  };
  const show = (event, id) => {
    const box = event.currentTarget.getBoundingClientRect();
    setTip({ id, x: box.left + box.width / 2, y: box.top });
  };
  const tipPerson = tip ? participants.find((p) => p.id === tip.id) : null;
  const tipInfo = tipPerson ? info(tipPerson) : null;

  return (
    <section aria-label={copy.crowdTitle} className="relative min-h-0 flex-1 overflow-y-auto rounded-lg border border-line bg-alt px-3 py-3">
      {participants.length === 0 ? (
        <p className="m-0 py-6 text-center text-muted">{contest.live.testWelcome.empty}</p>
      ) : (
        <ul className="m-0 grid list-none gap-x-2 gap-y-3 p-0" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(68px, 1fr))' }}>
          {participants.map((p, i) => {
            const { attempted, finished, total: n } = info(p);
            const share = n ? Math.min(1, attempted / n) : 0;
            return (
              <li key={p.id ?? `${p.name}-${i}`} className="mx-auto w-full max-w-[84px]">
                <div
                  tabIndex={0}
                  role="img"
                  aria-label={`${p.name}. ${copy.attempted(attempted, n || '?')}`}
                  onMouseEnter={(e) => show(e, p.id)}
                  onMouseLeave={() => setTip(null)}
                  onFocus={(e) => show(e, p.id)}
                  onBlur={() => setTip(null)}
                  onClick={(e) => (tip?.id === p.id ? setTip(null) : show(e, p.id))}
                  className="cursor-pointer rounded-md outline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-action"
                >
                  <Person seed={i + 1} />
                  <div className="mx-auto mt-0.5 h-1 w-3/4 overflow-hidden rounded-full bg-line">
                    <div className={`h-full transition-[width] duration-500 ${finished ? 'bg-success' : 'bg-action'}`} style={{ width: `${Math.round(share * 100)}%` }} />
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {tip && tipPerson && (
        <div
          role="tooltip"
          className="pointer-events-none fixed z-40 -translate-x-1/2 -translate-y-full rounded-md bg-ink px-3 py-2 text-center text-white shadow-[0_8px_24px_rgba(15,23,42,.3)]"
          style={{ left: Math.min(Math.max(tip.x, 90), window.innerWidth - 90), top: tip.y - 8 }}
        >
          <div className="max-w-[200px] truncate text-sm font-bold">{tipPerson.name}</div>
          <div className="font-mono text-xs tabular-nums opacity-90">{copy.attempted(tipInfo.attempted, tipInfo.total || '?')}</div>
          {tipInfo.finished && <div className="font-mono text-[10px] tracking-[0.14em] text-[#7DD3FC]">{copy.finished.toUpperCase()}</div>}
        </div>
      )}
    </section>
  );
}
