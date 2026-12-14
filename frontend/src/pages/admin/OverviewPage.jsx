import { useOutletContext } from 'react-router-dom';
import Card from '../../components/ui/Card.jsx';
import { Loading, ErrorBlock } from '../../components/ui/StateBlock.jsx';
import Stat from '../../components/charts/Stat.jsx';
import LineChart from '../../components/charts/LineChart.jsx';
import HBars from '../../components/charts/HBars.jsx';
import { useApi } from '../../hooks/useApi';
import { getOverview } from '../../services/admin';
import { admin } from '../../content/admin.js';
import { num, pct, mins, change } from '../../utils/adminFormat';

const copy = admin.overview;
const BLUE = '#2563EB';
const TEAL = '#0D9488';

export default function OverviewPage() {
  const { range } = useOutletContext();
  const valid = range.from && range.to && range.from <= range.to;
  const data = useApi(() => (valid ? getOverview({ from: range.from, to: range.to }) : Promise.resolve(null)), [range.from, range.to], { key: `admin-overview:${range.from}:${range.to}`, ttl: 60_000 });

  if (data.loading && !data.data) return <Loading />;
  if (data.error && !data.data) return <ErrorBlock message={data.error} onRetry={data.reload} />;
  const o = data.data;
  if (!o) return null;
  const c = o.current;
  const p = o.prior;
  const k = admin.kpi;
  const dim = data.loading ? 'opacity-60' : '';

  return (
    <div className={`flex flex-col gap-6 transition-opacity ${dim}`}>
      <p className="text-sm text-muted">{admin.range.compare(o.range.prior.from, o.range.prior.to)}</p>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Key numbers">
        <Stat label={k.contests.label} hint={k.contests.hint} value={num(c.contestsCompleted)} delta={change(c.contestsCompleted, p.contestsCompleted)} />
        <Stat label={k.organizers.label} hint={k.organizers.hint} value={num(c.activeOrganizers)} delta={change(c.activeOrganizers, p.activeOrganizers)} />
        <Stat label={k.newUsers.label} hint={k.newUsers.hint} value={num(c.newUsers)} delta={change(c.newUsers, p.newUsers)} />
        <Stat label={k.completion.label} hint={k.completion.hint} value={pct(c.completionRate)} points={c.completionRate != null && p.completionRate != null ? Math.round((c.completionRate - p.completionRate) * 1000) / 10 : null} />
        <Stat label={k.participants.label} hint={k.participants.hint} value={num(c.participants)} delta={change(c.participants, p.participants)} />
        <Stat label={k.avgParticipants.label} hint={k.avgParticipants.hint} value={c.avgParticipants ?? '–'} delta={c.avgParticipants != null && p.avgParticipants ? change(c.avgParticipants, p.avgParticipants) : null} />
        <Stat label={k.duration.label} hint={k.duration.hint} value={mins(c.avgDurationMinutes)} />
        <Stat label={k.activation.label} hint={k.activation.hint} value={pct(o.activation.rate)} note={admin.activationNote(o.activation.eligible)} />
        <Stat label={k.repeat.label} hint={k.repeat.hint} value={num(c.repeatOrganizers)} delta={change(c.repeatOrganizers, p.repeatOrganizers)} />
        <Stat label={k.returning.label} hint={k.returning.hint} value={num(c.returningOrganizers)} delta={change(c.returningOrganizers, p.returningOrganizers)} />
      </section>

      <Card className="flex flex-col gap-3">
        <h2 className="text-lg">{copy.liveTitle}</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {o.live && <Stat label={copy.liveSockets} value={num(o.live.sockets)} />}
          {o.live && <Stat label={copy.liveOpen} value={num(o.live.openContests)} />}
          <Stat label={copy.liveRunning} value={num(o.totals.liveNow)} />
        </div>
        <p className="text-sm text-muted">{copy.liveNote}</p>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <LineChart
            title={copy.charts.contestsTitle}
            data={o.series}
            series={[
              { key: 'created', label: copy.charts.created, color: BLUE },
              { key: 'completed', label: copy.charts.completed, color: TEAL, dash: '5 4' },
            ]}
          />
        </Card>
        <Card>
          <LineChart title={copy.charts.usersTitle} data={o.series} series={[{ key: 'newUsers', label: copy.charts.newUsers, color: BLUE }]} />
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="flex flex-col gap-3">
          <h2 className="text-lg">{copy.levelsTitle}</h2>
          <HBars items={o.totals.levels.map((l) => ({ key: l.key, label: l.name, value: l.users }))} format={num} />
        </Card>
        <Card className="flex flex-col gap-3">
          <h2 className="text-lg">{copy.totalsTitle}</h2>
          <dl className="m-0 grid grid-cols-[1fr_auto] gap-x-4 gap-y-2 text-sm">
            {[
              [copy.totals.users, o.totals.users],
              [copy.totals.contests, o.totals.contests],
              [copy.totals.finished, o.totals.finished],
              [copy.totals.organizers7, o.totals.organizers7d],
              [copy.totals.organizers30, o.totals.organizers30d],
            ].map(([label, value]) => (
              <div key={label} className="contents">
                <dt className="text-muted">{label}</dt>
                <dd className="m-0 text-right font-mono tabular-nums">{num(value)}</dd>
              </div>
            ))}
          </dl>
        </Card>
      </div>

      <Card className="flex flex-col gap-2 bg-alt">
        <h2 className="text-lg">{copy.next.title}</h2>
        <p className="text-sm text-muted">{copy.next.body}</p>
        <ul className="m-0 grid gap-1 pl-5 text-sm sm:grid-cols-2">
          {copy.next.items.map((item) => <li key={item}>{item}</li>)}
        </ul>
      </Card>
    </div>
  );
}
