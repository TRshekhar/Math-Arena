import { useEffect, useRef, useState } from 'react';
import Dialog from '../../../components/ui/Dialog.jsx';
import { contest } from '../../../content/contest.js';

const copy = contest.live.test.board;

const list = (data) => (Array.isArray(data) ? data : data?.answers || data?.list || data?.rows || []);

// Is a saved answer the right one? The server's own verdict when it sends one, otherwise compared with the right answer.
function isRight(row, question) {
  if (typeof row.correct === 'boolean') return row.correct;
  const given = String(row.answer ?? row.value ?? '').trim().toLowerCase();
  const right = String(question?.correctAnswer ?? '').trim().toLowerCase();
  if (!given || !right) return false;
  if (given === right) return true;
  const a = Number(given);
  const b = Number(right);
  return Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= Math.max(0.01, Math.abs(b) * 0.01);
}

// The test leaderboard: who has answered how many questions, and how many of those are right.
// Correct answers are counted from the answers saved so far; the final scores come with the results when the test ends.
export default function TestBoardDialog({ open, onClose, participants, progress, test, fetchAnswers }) {
  const [counts, setCounts] = useState(null); // participantId -> { correct, wrong, attempted } | null while unknown
  const [state, setState] = useState('idle'); // idle | loading | ready | unavailable
  // The parent re-renders with the clock many times a second; keep the latest function in a ref so the refresh below does not restart.
  const fetchRef = useRef(fetchAnswers);
  fetchRef.current = fetchAnswers;
  const questions = test?.questions;

  useEffect(() => {
    if (!open || !questions?.length) return undefined;
    let stop = false;
    const load = async () => {
      setState((s) => (s === 'ready' ? s : 'loading'));
      try {
        const next = {};
        // A few questions at a time, so a long test does not flood the connection.
        for (let at = 0; at < questions.length; at += 8) {
          const slice = questions.slice(at, at + 8);
          const results = await Promise.all(slice.map((q) => fetchRef.current(q.index)));
          results.forEach((data, i) => {
            list(data).forEach((row) => {
              const id = row.participantId ?? row.participant?.id ?? row.id;
              if (id == null) return;
              const now = next[id] || { correct: 0, wrong: 0, attempted: 0 };
              const right = isRight(row, slice[i]);
              next[id] = { correct: now.correct + (right ? 1 : 0), wrong: now.wrong + (right ? 0 : 1), attempted: now.attempted + 1 };
            });
          });
        }
        if (!stop) { setCounts(next); setState('ready'); }
      } catch {
        if (!stop) setState('unavailable');
      }
    };
    load();
    const id = setInterval(load, 10000);
    return () => { stop = true; clearInterval(id); };
  }, [open, questions]);

  const total = test?.questions?.length || 0;
  const rows = participants
    .map((p) => {
      const got = counts?.[p.id];
      const attempted = progress[p.id]?.attempted ?? got?.attempted ?? p.attempted ?? 0;
      return { id: p.id, name: p.name, attempted, finished: Boolean(progress[p.id]?.finished ?? p.finished), correct: got?.correct ?? 0, wrong: got?.wrong ?? 0 };
    })
    .sort((a, b) => b.correct - a.correct || b.attempted - a.attempted || a.name.localeCompare(b.name));
  const scored = state === 'ready';

  return (
    <Dialog open={open} onClose={onClose} title={copy.title} closeLabel={contest.live.kick.close} wide>
      {rows.length === 0 ? (
        <p className="text-muted">{copy.empty}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[460px] border-collapse text-left">
            <thead>
              <tr className="font-mono text-[11px] tracking-[0.14em] text-muted">
                <th className="py-2 pr-3">#</th>
                <th className="py-2 pr-3">{copy.player}</th>
                <th className="py-2 pr-3 text-right">{copy.attempted}</th>
                <th className="py-2 pr-3 text-right">{copy.correct}</th>
                <th className="py-2 text-right">{copy.wrong}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={row.id} className="border-t border-line">
                  <td className="py-2 pr-3 font-mono text-sm text-muted">{index + 1}</td>
                  <td className="py-2 pr-3">
                    <span className="inline-block rounded-xs bg-action px-3 py-1 font-semibold text-white">{row.name}</span>
                    {row.finished && <span className="ml-2 rounded-xs bg-success-soft px-2 py-0.5 text-xs font-semibold text-success-ink">{copy.finished}</span>}
                  </td>
                  <td className="py-2 pr-3 text-right font-mono tabular-nums">{row.attempted}/{total}</td>
                  <td className="py-2 pr-3 text-right font-mono font-semibold tabular-nums text-success-ink">{scored ? row.correct : '–'}</td>
                  <td className="py-2 text-right font-mono tabular-nums text-danger">{scored ? row.wrong : '–'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="mb-0 mt-4 text-sm text-muted">{state === 'unavailable' ? copy.unavailable : state === 'loading' ? copy.loading : copy.note}</p>
    </Dialog>
  );
}
