import { useEffect, useState } from 'react';
import Dialog from '../../../components/ui/Dialog.jsx';
import { contest } from '../../../content/contest.js';

const copy = contest.live.test.reportsDialog;

// Every report from the contestants, grouped by question (most reported first), with a button to open that question.
export default function ReportsDialog({ open, onClose, reports, questions, onShow }) {
  const [, tick] = useState(0);
  useEffect(() => {
    if (!open) return undefined;
    const id = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, [open]);

  const groups = Object.values(
    reports.reduce((all, r) => {
      (all[r.questionIndex] ||= { index: r.questionIndex, items: [] }).items.push(r);
      return all;
    }, {}),
  ).sort((a, b) => b.items.length - a.items.length || a.index - b.index);
  const ago = (at) => {
    const s = Math.max(0, Math.round((Date.now() - at) / 1000));
    return s < 60 ? `${s} s ago` : s < 3600 ? `${Math.floor(s / 60)} min ago` : `${Math.floor(s / 3600)} h ago`;
  };

  return (
    <Dialog open={open} onClose={onClose} title={copy.title} closeLabel={contest.live.kick.close} wide>
      {groups.length === 0 ? (
        <p className="text-muted">{copy.empty}</p>
      ) : (
        <div className="flex flex-col gap-5">
          <p className="m-0 text-muted">{copy.summary(reports.length, groups.length)}</p>
          {groups.map((group) => {
            const q = questions.find((x) => x.index === group.index);
            return (
              <section key={group.index} className="rounded-md border border-line">
                <header className="flex items-start justify-between gap-3 border-b border-line bg-alt px-4 py-3">
                  <div className="min-w-0">
                    <p className="m-0 font-mono text-xs font-semibold tracking-[0.12em] text-muted">{copy.question(group.index + 1)} · {copy.count(group.items.length)}</p>
                    {q && <p className="m-0 mt-1 line-clamp-2 font-semibold">{q.text}</p>}
                  </div>
                  <button type="button" onClick={() => onShow(group.index)} className="shrink-0 rounded-xs bg-ink px-3 py-1.5 text-sm font-semibold text-white">{copy.show}</button>
                </header>
                <ul className="m-0 flex list-none flex-col p-0">
                  {[...group.items].sort((a, b) => (b.at || 0) - (a.at || 0)).map((r, i) => (
                    <li key={r.id ?? i} className="flex flex-col gap-1 border-t border-line px-4 py-2.5 first:border-t-0">
                      <p className="m-0 flex flex-wrap items-center gap-2">
                        <strong>{r.name}</strong>
                        <span className="rounded-xs bg-warn-soft px-2 py-0.5 text-xs font-semibold text-warn">{r.reason}</span>
                        {r.at && <span className="text-xs text-muted">{ago(r.at)}</span>}
                      </p>
                      {r.message && <p className="m-0 text-muted">{r.message}</p>}
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </Dialog>
  );
}
