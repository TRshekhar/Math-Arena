import { Link, useParams } from 'react-router-dom';
import PageHeader from '../../components/ui/PageHeader.jsx';
import Container from '../../components/ui/Container.jsx';
import Chip from '../../components/ui/Chip.jsx';
import { Empty, ErrorBlock, Loading } from '../../components/ui/StateBlock.jsx';
import { getHistory, listAnswers } from '../../services/history';
import { useApi } from '../../hooks/useApi';
import TestAnalysis from './TestAnalysis.jsx';
import SubjectiveReview from './SubjectiveReview.jsx';
import { app } from '../../content/app.js';
import { ROUTES } from '../../config/routes';
import { usePageTitle } from '../../hooks/usePageTitle';
import { shortDate } from '../../utils/apiData';
import { smartGradingOf } from '../../utils/gradingSetting';
import { useEntitlements } from '../../hooks/useEntitlements';

const copy = app.history;
const detail = copy.detail;
const dash = (value) => (value === undefined || value === null || value === '' ? '—' : String(value));
const seconds = (ms) => (ms === undefined || ms === null ? '—' : `${(ms / 1000).toFixed(1)}s`);

function Table({ columns, children }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-line bg-surface">
      <table className="w-full min-w-[560px] border-collapse text-left">
        <thead>
          <tr className="bg-alt">
            {columns.map((column) => (
              <th key={column} scope="col" className="label-caps border-b border-line px-4 py-3 text-muted">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="tabular-nums">{children}</tbody>
      </table>
    </div>
  );
}

export default function HistoryDetailPage() {
  usePageTitle('Contest result');
  const { id } = useParams();
  const { can } = useEntitlements();
  const summary = useApi(() => getHistory(id), [id], { key: `history:${id}`, ttl: 300_000 });
  const answers = useApi(() => listAnswers(id), [id], { key: `history-answers:${id}`, ttl: 300_000 });
  const contest = summary.data?.contest;
  const standings = summary.data?.results?.standings || [];
  const questions = summary.data?.questions || [];
  const teams = summary.data?.results?.teams || [];
  // A test has no teams and no winner: no win or loss tag, the analysis instead.
  const isTest = contest?.kind === 'test';
  // A one-screen contest keeps only its summary on the server: no questions, no standings, no answers.
  const summaryOnly = Boolean(contest) && questions.length === 0 && standings.length === 0;

  return (
    <>
      <PageHeader eyebrow={copy.eyebrow} title={contest?.name || detail.title}>
        {contest && (
          <div className="flex flex-wrap gap-2">
            {contest.date && <Chip tone="neutral">{shortDate(contest.date)}</Chip>}
            {contest.type && <Chip tone="neutral">{contest.type}</Chip>}
            {contest.status && <Chip tone="action">{contest.status}</Chip>}
            {contest.winner && !isTest && <Chip tone="success">{contest.winner}</Chip>}
          </div>
        )}
      </PageHeader>

      <Container className="flex flex-col gap-6">
        <Link to={ROUTES.history} className="self-start font-semibold text-action">
          ← {copy.back}
        </Link>

        {summary.loading && <Loading />}
        {summary.error && <ErrorBlock message={summary.error} onRetry={summary.reload} />}

        {!summary.loading && !summary.error && (
          <>
            {!isTest && teams.length > 0 && (
              <div className="flex flex-wrap gap-3">
                {teams.map((team) => (
                  <Chip key={team.team} tone="neutral">
                    {team.name}: {team.score}
                  </Chip>
                ))}
              </div>
            )}

            <section className="flex flex-col gap-3">
              <h2 className="text-xl">{detail.standings}</h2>
              {standings.length === 0 ? (
                <Empty>{detail.noStandings}</Empty>
              ) : (
                <Table columns={isTest ? detail.testStandingCols : detail.standingCols}>
                  {standings.map((row) => (
                    <tr key={row.participantId} className="border-b border-line last:border-b-0">
                      <td className="px-4 py-3 font-mono">{row.rank}</td>
                      <td className="px-4 py-3 font-semibold">{row.name}</td>
                      {!isTest && <td className="px-4 py-3">{row.team ?? '—'}</td>}
                      <td className="px-4 py-3">{dash(row.score)}</td>
                      <td className="px-4 py-3">
                        {dash(row.correct)} / {dash(row.answered)}
                      </td>
                      <td className="px-4 py-3">{row.accuracy !== undefined ? `${row.accuracy}%` : '—'}</td>
                    </tr>
                  ))}
                </Table>
              )}
            </section>

            {isTest && questions.length > 0 && !answers.loading && !answers.error && (
              <TestAnalysis contestId={id} questions={questions} answers={answers.data || []} />
            )}

            {can('writtenReview') && questions.some((q) => q.questionType === 'subjective') && !answers.loading && !answers.error && (
              <SubjectiveReview contestId={id} questions={questions} answers={answers.data || []} smart={smartGradingOf(contest?.settings, id)} />
            )}

            {questions.length > 0 && (
              <section className="flex flex-col gap-3">
                <h2 className="text-xl">{detail.questions}</h2>
                <Table columns={detail.questionCols}>
                  {questions.map((row) => (
                    <tr key={row.position} className="border-b border-line align-top last:border-b-0">
                      <td className="px-4 py-3 font-mono">{row.position}</td>
                      <td className="px-4 py-3 font-semibold">{dash(row.questionText)}</td>
                      <td className="px-4 py-3">{dash(row.answered)}</td>
                      <td className="px-4 py-3">{dash(row.correct)}</td>
                      <td className="px-4 py-3">{seconds(row.avgCorrectMs)}</td>
                    </tr>
                  ))}
                </Table>
              </section>
            )}
          </>
        )}

        <section className="flex flex-col gap-3">
          <h2 className="text-xl">{isTest ? detail.allAnswers : detail.answers}</h2>
          {summaryOnly && !summary.loading && <Empty>{detail.summaryOnly}</Empty>}
          {!summaryOnly && answers.loading && <Loading />}
          {!summaryOnly && answers.error && <ErrorBlock message={answers.error} onRetry={answers.reload} />}
          {!summaryOnly && !answers.loading && !answers.error && (answers.data || []).length === 0 && <Empty>{detail.noAnswers}</Empty>}
          {!summaryOnly && !answers.loading && !answers.error && (answers.data || []).length > 0 && (
            <Table columns={detail.answerCols}>
              {answers.data.map((row) => (
                <tr key={row.id} className="border-b border-line last:border-b-0">
                  <td className="px-4 py-3 font-semibold">{dash(row.name)}</td>
                  <td className="px-4 py-3 font-mono">{dash(row.position)}</td>
                  <td className="px-4 py-3">{dash(row.answer)}</td>
                  <td className={`px-4 py-3 ${row.correct ? 'text-success-ink' : 'text-danger'}`}>{row.correct ? '✓' : '✗'}</td>
                  <td className="px-4 py-3">
                    {seconds(row.ms)}
                    {row.speed && <span className="ml-2 text-xs text-muted">{row.speed}</span>}
                  </td>
                </tr>
              ))}
            </Table>
          )}
        </section>
      </Container>
    </>
  );
}
