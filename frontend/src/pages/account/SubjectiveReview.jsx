import { useMemo, useState } from 'react';
import Chip from '../../components/ui/Chip.jsx';
import Button from '../../components/ui/Button.jsx';
import Card from '../../components/ui/Card.jsx';
import { Loading } from '../../components/ui/StateBlock.jsx';
import { getReviewQuestions } from '../../services/history';
import { useApi } from '../../hooks/useApi';
import { useAccountPrefs } from '../../hooks/useAccountPrefs';
import { reviewWritten } from '../../utils/gradingReview';
import { downloadCsv } from '../../utils/csv';
import { app } from '../../content/app.js';
import { useEntitlements } from '../../hooks/useEntitlements';

const copy = app.history.detail.grading;
const TONE = { exact: 'success', near: 'success', partial: 'warn', wrong: 'danger', blank: 'neutral' };

function Tile({ label, value, hint }) {
  return (
    <div className="rounded-md border border-line bg-surface p-4" title={hint}>
      <p className="font-display text-2xl font-extrabold tabular-nums">{value}</p>
      <p className="mt-1 text-sm text-muted">{label}</p>
    </div>
  );
}

const marksText = (marks) => (Number.isInteger(marks) ? String(marks) : marks.toFixed(1));

// Written (free-text) answers of a finished contest with a suggested verdict and marks for each (see utils/grading.js).
export default function SubjectiveReview({ contestId, questions, answers, smart = true }) {
  const [prefs, updatePrefs] = useAccountPrefs();
  const { can } = useEntitlements();
  const [maxText, setMaxText] = useState(String(prefs.marksPerQuestion || 10));
  const ids = useMemo(() => questions.map((q) => q.questionId), [questions]);
  const bank = useApi(() => getReviewQuestions(ids), [ids.join(',')], { key: `review-questions:${contestId}`, ttl: 600_000 });

  const max = Math.min(100, Math.max(1, Number(maxText) || 10));
  const review = useMemo(() => (bank.data ? reviewWritten({ questions, answers, bank: bank.data, maxMarks: max }) : null), [bank.data, questions, answers, max]);

  if (bank.loading || !review) return <Loading label={copy.loading} />;
  if (!review.groups.length) return null;
  const { summary } = review;

  const changeMax = (event) => {
    setMaxText(event.target.value);
    const next = Number(event.target.value);
    if (Number.isFinite(next) && next >= 1 && next <= 100) updatePrefs({ marksPerQuestion: next });
  };

  const download = () => {
    const rows = [copy.csvHead];
    review.groups.forEach((g) => {
      g.rows.forEach((r) => {
        rows.push([copy.question(g.position), r.name, r.team ?? '', r.answer, g.model ?? '', r.serverRight ? copy.server.right : copy.server.wrong, r.result ? copy.verdict[r.result.verdict] : '', (r.result?.reasons || []).map((k) => copy.reasons[k]).join('; '), r.result ? marksText(r.marks) : '', r.result ? max : '']);
      });
    });
    downloadCsv(copy.csvName(contestId), rows);
  };

  return (
    <section className="flex flex-col gap-4" aria-label={copy.title}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-xl">{copy.title}</h2>
          <p className="mt-1 max-w-2xl text-sm text-muted">{copy.note}</p>
          {!smart && <p className="mt-2 max-w-2xl rounded-md border border-line bg-alt px-3 py-2 text-sm">{copy.smartOff}</p>}
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-sm font-semibold">
            {copy.marks}
            <input type="number" inputMode="numeric" min="1" max="100" value={maxText} onChange={changeMax} className="h-11 w-28 rounded-md border-[1.5px] border-line bg-surface px-3 font-mono text-base" />
          </label>
          {can('resultsExport') && <Button variant="outline" onClick={download}>{copy.download}</Button>}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Tile label={copy.tiles.answers} value={summary.answers} />
        <Tile label={copy.tiles.server} value={summary.serverRight} />
        <Tile label={copy.tiles.gain} value={summary.gain} hint={copy.gainHint} />
        <Tile label={copy.tiles.partial} value={summary.partial} />
      </div>

      {review.groups.map((g, index) => (
        <details key={g.position} open={index === 0 || g.gain > 0} className="rounded-md border border-line bg-surface">
          <summary className="cursor-pointer list-none px-4 py-3">
            <span className="font-mono text-sm text-muted">{copy.question(g.position)}</span>
            <span className="block font-semibold">{g.text || copy.question(g.position)}</span>
            <span className="mt-1 block text-sm text-muted">
              {g.known ? (
                <>
                  {copy.model}: <b className="text-ink">{g.model}</b> · {copy.counts(g.rows.length, g.gain)}
                </>
              ) : (
                copy.noModel
              )}
            </span>
          </summary>
          {g.known && g.rows.length > 0 && (
            <div className="overflow-x-auto border-t border-line">
              <table className="w-full min-w-[640px] border-collapse text-sm">
                <thead>
                  <tr className="text-left">
                    {copy.cols.map((c, i) => (
                      <th key={c} className={`label-caps px-4 py-2 ${i === 4 ? 'text-right' : ''}`}>{c}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {g.rows.map((r) => (
                    <tr key={r.id} className={`border-t border-line align-top ${r.change === 'gain' ? 'bg-success-soft/40' : ''}`}>
                      <td className="px-4 py-2.5 font-semibold">{r.name}</td>
                      <td className="px-4 py-2.5">{r.answer || <span className="text-muted">{copy.noAnswer}</span>}</td>
                      <td className="px-4 py-2.5">
                        <Chip tone={r.serverRight ? 'success' : 'neutral'}>{r.serverRight ? copy.server.right : copy.server.wrong}</Chip>
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Chip tone={TONE[r.result.verdict]}>{copy.verdict[r.result.verdict]}</Chip>
                          {r.change === 'gain' && <Chip tone="success">{copy.gainFlag}</Chip>}
                          {r.change === 'lose' && <Chip tone="warn">{copy.loseFlag}</Chip>}
                          {r.result.review && <Chip tone="warn">{copy.check}</Chip>}
                        </div>
                        {r.result.reasons.length > 0 && <p className="mt-1 text-xs text-muted">{r.result.reasons.map((k) => copy.reasons[k]).join(' · ')}</p>}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                        {marksText(r.marks)} / {max}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </details>
      ))}

      {review.totals.length > 0 && (
        <Card>
          <h3 className="text-base">{copy.totalsTitle}</h3>
          <ul className="m-0 mt-2 flex list-none flex-col gap-1 p-0">
            {review.totals.map((p) => (
              <li key={p.id} className="flex justify-between gap-3 text-sm">
                <span className="font-semibold">{p.name}</span>
                <span className="font-mono tabular-nums">{marksText(p.marks)} / {p.max}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </section>
  );
}
