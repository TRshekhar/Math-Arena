import { useMemo, useState } from 'react';
import Chip from '../../components/ui/Chip.jsx';
import { Loading } from '../../components/ui/StateBlock.jsx';
import { getReviewQuestions } from '../../services/history';
import { useApi } from '../../hooks/useApi';
import { analyseTest } from '../../utils/analysis';
import { app } from '../../content/app.js';

const copy = app.history.detail.analysis;
const BAR = { strong: 'bg-success', average: 'bg-warn', weak: 'bg-danger', unknown: 'bg-line' };
const TONE = { strong: 'success', average: 'warn', weak: 'danger', unknown: 'neutral' };
const pct = (value) => `${Math.round(value * 100)}%`;
const seconds = (ms) => (ms === null || ms === undefined ? '—' : `${(ms / 1000).toFixed(1)}s`);

function Stat({ label, value }) {
  return (
    <div className="rounded-lg border border-line bg-surface px-5 py-4">
      <div className="label-caps text-muted">{label}</div>
      <div className="mt-1 font-display text-3xl font-extrabold tabular-nums">{value}</div>
    </div>
  );
}

// One horizontal bar: how much of a topic (or difficulty) was answered correctly.
function Bar({ label, share, level, right, note }) {
  return (
    <li className="flex flex-col gap-1">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="font-semibold">{label}</span>
        <span className="text-sm text-muted">{right}</span>
      </div>
      <div className="h-3 overflow-hidden rounded-full bg-alt" role="img" aria-label={`${label}: ${pct(share)}`}>
        <div className={`h-full ${BAR[level]}`} style={{ width: pct(share) }} />
      </div>
      {note && <div className="text-xs text-muted">{note}</div>}
    </li>
  );
}

// The analysis of a finished test contest: topic strengths of the whole group, the questions most people missed,
// and one report per contestant with every wrong answer next to the correct one.
export default function TestAnalysis({ contestId, questions, answers }) {
  const ids = useMemo(() => questions.map((q) => q.questionId), [questions]);
  const bank = useApi(() => getReviewQuestions(ids), [ids.join(',')], { key: `review-questions:${contestId}`, ttl: 600_000 });
  const analysis = useMemo(() => analyseTest({ questions, details: bank.data || new Map(), answers }), [questions, bank.data, answers]);
  const [chosen, setChosen] = useState(null);

  if (bank.loading) return <Loading label={copy.loading} />;
  const person = analysis.people.find((p) => String(p.id) === String(chosen)) || analysis.people[0];
  const total = analysis.summary.questions;

  return (
    <section className="flex flex-col gap-6" aria-label={copy.title}>
      <div>
        <h2 className="text-xl">{copy.title}</h2>
        <p className="mt-1 max-w-[720px] text-sm text-muted">{copy.note}</p>
      </div>

      <div className="grid grid-cols-3 gap-3 max-sm:grid-cols-1">
        <Stat label={copy.overview.contestants} value={analysis.summary.contestants} />
        <Stat label={copy.overview.questions} value={total} />
        <Stat label={copy.overview.accuracy} value={`${analysis.summary.averageAccuracy}%`} />
      </div>

      <div className="grid grid-cols-2 gap-6 max-lg:grid-cols-1">
        <div className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-5">
          <h3 className="m-0 text-lg">{copy.topicsTitle}</h3>
          {analysis.summary.hasTopics ? (
            <ul className="m-0 flex list-none flex-col gap-4 p-0">
              {analysis.topics.map((t) => (
                <Bar key={t.name} label={t.name} share={t.accuracy} level={t.level} right={`${copy.levels[t.level]} · ${copy.answersIn(t.c, t.n)}`} />
              ))}
            </ul>
          ) : (
            <p className="m-0 text-muted">{copy.noTopics}</p>
          )}
        </div>

        <div className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-5">
          <h3 className="m-0 text-lg">{copy.missedTitle}</h3>
          {analysis.mostMissed.length === 0 ? (
            <p className="m-0 text-muted">{copy.noWrong}</p>
          ) : (
            <ol className="m-0 flex list-none flex-col gap-3 p-0">
              {analysis.mostMissed.map((q) => (
                <li key={q.position} className="flex flex-col gap-1 border-t border-line pt-3 first:border-t-0 first:pt-0">
                  <span className="font-semibold"><span className="mr-2 font-mono text-muted">{q.position}</span>{q.text}</span>
                  <span className="text-sm text-muted">{copy.missedShare(Math.round(q.share * 100), q.correct, q.answered)}</span>
                  <span className="text-sm"><span className="text-muted">{copy.correctAnswer}: </span><strong className="text-success-ink">{q.known ? q.correctAnswer : copy.unknownCorrect}</strong></span>
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>

      {person && (
        <div className="flex flex-col gap-5 rounded-lg border border-line bg-surface p-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h3 className="m-0 text-lg">{copy.contestantTitle}</h3>
            <label className="flex flex-col gap-1 text-sm font-semibold">
              {copy.choose}
              <select value={person.id} onChange={(e) => setChosen(e.target.value)} className="h-11 min-w-[200px] rounded-md border-[1.5px] border-line bg-surface px-3 text-base font-normal">
                {analysis.people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <span className="font-display text-4xl font-extrabold tabular-nums">{person.accuracy}%</span>
            <span className="text-muted">{copy.accuracy} · {copy.attempted(person.attempted, total)} · {copy.answersIn(person.correct, person.attempted)}</span>
          </div>

          <div className="grid grid-cols-2 gap-5 max-md:grid-cols-1">
            <div>
              <h4 className="m-0 mb-2 text-base">{copy.strongTitle}</h4>
              <div className="flex flex-wrap gap-2">
                {person.strong.length === 0 ? <span className="text-muted">{copy.none}</span> : person.strong.map((t) => <Chip key={t.name} tone="success">{t.name} · {copy.answersIn(t.c, t.n)}</Chip>)}
              </div>
            </div>
            <div>
              <h4 className="m-0 mb-2 text-base">{copy.weakTitle}</h4>
              <div className="flex flex-wrap gap-2">
                {person.weak.length === 0 ? <span className="text-muted">{copy.none}</span> : person.weak.map((t) => <Chip key={t.name} tone="danger">{t.name} · {copy.answersIn(t.c, t.n)}</Chip>)}
              </div>
            </div>
          </div>

          {analysis.summary.hasTopics && (
            <ul className="m-0 flex list-none flex-col gap-4 p-0">
              {person.categories.map((t) => (
                <Bar key={t.name} label={t.name} share={t.mastery} level={t.level} right={`${copy.levels[t.level]} · ${copy.answersIn(t.c, t.n)}`} note={t.n >= 2 ? copy.confidence[t.confidence] : null} />
              ))}
            </ul>
          )}

          <div className="grid grid-cols-2 gap-5 max-md:grid-cols-1">
            <div>
              <h4 className="m-0 mb-2 text-base">{copy.difficultyTitle}</h4>
              <ul className="m-0 flex list-none flex-col gap-3 p-0">
                {['easy', 'medium', 'hard'].filter((d) => person.levels[d].n > 0).map((d) => {
                  const { n, c } = person.levels[d];
                  return <Bar key={d} label={copy.difficulty[d]} share={c / n} level={c / n >= 0.7 ? 'strong' : c / n < 0.5 ? 'weak' : 'average'} right={copy.answersIn(c, n)} />;
                })}
              </ul>
            </div>
            {person.speed && (
              <div>
                <h4 className="m-0 mb-2 text-base">{copy.speedTitle}</h4>
                <p className="m-0 text-muted">{copy.speed[person.speed.label]}</p>
              </div>
            )}
          </div>

          {person.insights.length > 0 && (
            <div>
              <h4 className="m-0 mb-2 text-base">{copy.insightsTitle}</h4>
              <ul className="m-0 flex list-disc flex-col gap-1.5 pl-5">
                {person.insights.map((i) => <li key={i.key}>{copy.insights[i.key](i)}</li>)}
              </ul>
            </div>
          )}

          <div>
            <h4 className="m-0 mb-2 text-base">{copy.wrongTitle}</h4>
            {person.wrongAnswers.length === 0 ? (
              <p className="m-0 text-success-ink">{copy.noWrong}</p>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-line">
                <table className="w-full min-w-[640px] border-collapse text-left">
                  <thead>
                    <tr className="bg-alt">
                      {copy.wrongCols.map((c) => <th key={c} scope="col" className="label-caps border-b border-line px-4 py-3 text-muted">{c}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {person.wrongAnswers.map((w) => (
                      <tr key={w.position} className="border-b border-line align-top last:border-b-0">
                        <td className="px-4 py-3 font-mono">{w.position}</td>
                        <td className="px-4 py-3 font-semibold">{w.text}</td>
                        <td className="px-4 py-3 text-muted">{w.category}</td>
                        <td className="px-4 py-3 text-danger">{w.given || <span className="text-muted">{copy.blank}</span>}{w.ms != null && <span className="ml-2 text-xs text-muted">{seconds(w.ms)}</span>}</td>
                        <td className="px-4 py-3 font-semibold text-success-ink">{w.known ? w.correct : <span className="font-normal text-muted">{copy.unknownCorrect}</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
