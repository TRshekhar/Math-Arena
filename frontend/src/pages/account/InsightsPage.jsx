import { Link } from 'react-router-dom';
import PageHeader from '../../components/ui/PageHeader.jsx';
import Container from '../../components/ui/Container.jsx';
import Card from '../../components/ui/Card.jsx';
import Chip from '../../components/ui/Chip.jsx';
import { Empty, ErrorBlock, Loading } from '../../components/ui/StateBlock.jsx';
import { loadInsights } from '../../services/insights';
import { useApi } from '../../hooks/useApi';
import { app } from '../../content/app.js';
import { ROUTES } from '../../config/routes';
import { usePageTitle } from '../../hooks/usePageTitle';
import { shortDate } from '../../utils/apiData';
import LockedFeature from '../../components/ui/LockedFeature.jsx';
import { useEntitlements } from '../../hooks/useEntitlements';

const copy = app.insights;
const GOOD = new Set(['trendUp', 'bestTime']);

const tone = (accuracy) => (accuracy >= 0.7 ? 'bg-success' : accuracy < 0.5 ? 'bg-danger' : 'bg-warn');

function Bar({ label, right, ratio, color, sub }) {
  return (
    <li className="py-2.5">
      <div className="flex justify-between gap-3 text-sm">
        <span className="min-w-0 font-semibold">{label}</span>
        <span className="shrink-0 text-muted">{right}</span>
      </div>
      <div className="mt-1 h-2 overflow-hidden rounded-sm bg-alt">
        <div className={`h-full ${color}`} style={{ width: `${Math.max(3, Math.round(ratio * 100))}%` }} />
      </div>
      {sub && <p className="mt-0.5 text-xs text-muted">{sub}</p>}
    </li>
  );
}

function InsightsContent() {
  usePageTitle('Insights');
  const { data, loading, error, reload } = useApi(loadInsights, [], { key: 'insights', ttl: 5 * 60 * 1000 });
  const scored = (data?.contests || []).filter((c) => c.accuracy !== null);
  const trend = data?.summary.trend;

  return (
    <>
      <PageHeader eyebrow={copy.eyebrow} title={copy.title} />
      <Container className="flex flex-col gap-6 pb-10">
        {loading && <Loading label={copy.loading} />}
        {error && <ErrorBlock message={`${copy.loadError} ${error}`} onRetry={reload} />}
        {!loading && !error && data && scored.length === 0 && (
          <Empty>{copy.empty}</Empty>
        )}

        {!loading && !error && data && scored.length > 0 && (
          <>
            <p className="text-sm text-muted">{copy.note(data.summary.contests)}</p>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
              <Card className="p-4">
                <p className="font-display text-3xl font-extrabold tabular-nums">{data.summary.scored}</p>
                <p className="mt-1 text-sm text-muted">{copy.tiles.contests}</p>
              </Card>
              <Card className="p-4">
                <p className="font-display text-3xl font-extrabold tabular-nums">{data.summary.averageAccuracy}%</p>
                <p className="mt-1 text-sm text-muted">{copy.tiles.accuracy}</p>
              </Card>
              <Card className="p-4">
                <p className="font-display text-3xl font-extrabold">{trend ? (trend.direction === 'steady' ? copy.trend.steady : copy.trend[trend.direction](trend.change)) : '—'}</p>
                <p className="mt-1 text-sm text-muted">{trend ? copy.tiles.trend : copy.trend.none}</p>
              </Card>
            </div>

            <Card>
              <h2 className="text-lg">{copy.overTime}</h2>
              <p className="text-sm text-muted">{copy.overTimeHint}</p>
              <div className="mt-4 overflow-x-auto">
                <ol className="m-0 flex h-44 list-none items-end gap-2 p-0" style={{ minWidth: `${scored.length * 48}px` }}>
                  {scored.map((c) => (
                    <li key={c.id} className="flex h-full min-w-0 flex-1 flex-col justify-end text-center" title={`${c.name}: ${c.accuracy}%`}>
                      <span className="text-xs font-semibold tabular-nums">{c.accuracy}%</span>
                      <div className={`mx-auto mt-1 w-full max-w-9 rounded-t-sm ${tone(c.accuracy / 100)}`} style={{ height: `${Math.max(4, c.accuracy * 0.8)}%` }} />
                      <span className="mt-1 text-[11px] leading-tight text-muted">{new Date(c.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</span>
                    </li>
                  ))}
                </ol>
              </div>
            </Card>

            <Card>
              <h2 className="text-lg">{copy.suggestionsTitle}</h2>
              {data.suggestions.length === 0 ? (
                <p className="mt-2 text-muted">{copy.noSuggestions}</p>
              ) : (
                <ul className="m-0 mt-3 flex list-none flex-col gap-2.5 p-0">
                  {data.suggestions.map((s, i) => (
                    <li key={`${s.key}-${i}`} className="flex items-start gap-3">
                      <Chip tone={GOOD.has(s.key) ? 'success' : 'warn'} className="mt-0.5 shrink-0">{GOOD.has(s.key) ? '＋' : '!'}</Chip>
                      <p className="min-w-0">
                        {s.key === 'bestTime' ? copy.suggestions.bestTime({ ...s, bucket: copy.buckets[s.bucket].toLowerCase() }) : copy.suggestions[s.key](s)}
                        {s.key === 'hardQuestion' && (
                          <>
                            {' '}
                            <Link to={ROUTES.historyItem(s.contestId)} className="font-semibold text-action">Open contest</Link>
                          </>
                        )}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <div className="grid gap-6 md:grid-cols-2">
              <Card>
                <h2 className="text-lg">{copy.topicsTitle}</h2>
                <p className="text-sm text-muted">{copy.topicsHint}</p>
                <ul className="m-0 mt-2 list-none p-0">
                  {data.topics.map((t) => (
                    <Bar key={t.name} label={t.name} right={copy.topicLine(t)} ratio={t.accuracy} color={t.rated ? tone(t.accuracy) : 'bg-action'} sub={t.rated ? undefined : copy.notRated} />
                  ))}
                </ul>
              </Card>
              <Card>
                <h2 className="text-lg">{copy.timeTitle}</h2>
                <p className="text-sm text-muted">{copy.timeHint}</p>
                <ul className="m-0 mt-2 list-none p-0">
                  {data.buckets.map((b) => (
                    <Bar key={b.key} label={copy.buckets[b.key]} right={copy.bucketLine(b)} ratio={b.accuracy === null ? 0 : b.accuracy / 100} color={data.bestTime?.key === b.key ? 'bg-success' : 'bg-action'} />
                  ))}
                </ul>
              </Card>
            </div>

            <Card>
              <h2 className="text-lg">{copy.hardTitle}</h2>
              {data.hardQuestions.length === 0 ? (
                <p className="mt-2 text-muted">{copy.noHard}</p>
              ) : (
                <ul className="m-0 mt-2 list-none p-0">
                  {data.hardQuestions.map((q) => (
                    <li key={q.key} className="border-t border-line py-3 first:border-t-0">
                      <Link to={ROUTES.historyItem(q.contestId)} className="font-semibold text-ink no-underline hover:text-action">{q.text || `Question ${q.position}`}</Link>
                      <p className="text-sm text-muted">{copy.hardLine(q)}</p>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card padded={false}>
              <h2 className="px-5 pt-4 text-lg">{copy.summaryTitle}</h2>
              <ul className="m-0 mt-2 list-none p-0">
                {[...data.contests].reverse().map((c) => (
                  <li key={c.id} className="border-t border-line">
                    <Link to={ROUTES.historyItem(c.id)} className="block px-5 py-3 text-ink no-underline hover:bg-alt">
                      <p className="font-semibold">{c.name}</p>
                      <p className="text-sm text-muted">{shortDate(c.date)} · {copy.summary(c)}</p>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          </>
        )}
      </Container>
    </>
  );
}

export default function InsightsPage() {
  const { can } = useEntitlements();
  return can('insights') ? <InsightsContent /> : <LockedFeature />;
}
