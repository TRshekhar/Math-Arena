import { useOutletContext } from 'react-router-dom';
import Stat from '../../components/charts/Stat.jsx';
import LineChart from '../../components/charts/LineChart.jsx';
import HBars from '../../components/charts/HBars.jsx';
import Card from '../../components/ui/Card.jsx';
import Button from '../../components/ui/Button.jsx';
import { useApi } from '../../hooks/useApi';
import { getHealth } from '../../services/admin';
import { admin } from '../../content/admin.js';
import { num, pct, ms, mb, uptimeText, asDays } from '../../utils/adminFormat';
import { Report, Section, Table, barItems, useAutoRefresh, BLUE, TEAL } from './parts.jsx';

const copy = admin.health;
const LOOP_WARN_MS = 200;

function Now({ now }) {
  const c = copy.now;
  const up = now.database === 'ok';
  return (
    <Section title={copy.nowTitle}>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label={c.uptime} value={uptimeText(now.uptimeSeconds)} note={now.node} />
        <Stat label={c.database} value={up ? 'OK' : 'Down'} note={up ? c.databaseOk(now.databasePingMs) : c.databaseDown} />
        <Stat label={c.memory} value={mb(now.memory.rssMb)} note={c.memoryNote(now.memory.heapUsedMb)} />
        <Stat label={c.contests} value={num(now.openContests)} />
        <Stat label={c.sockets} value={num(now.connectedSockets)} />
      </div>
    </Section>
  );
}

export default function HealthPage() {
  const { range } = useOutletContext();
  // No shared cache here: the "right now" block must be fresh, so it is reloaded every 30 seconds.
  const state = useApi(() => getHealth({ from: range.from, to: range.to }), [range.from, range.to]);
  useAutoRefresh(state.reload, 30);

  return (
    <Report state={state}>
      {(d) => {
        const k = copy.kpi;
        const o = d.requests.overall;
        const days = asDays(d.daily);
        const system = asDays(d.system);
        const overloaded = d.system.some((s) => (s.maxEventLoopP99Ms ?? 0) > LOOP_WARN_MS);
        return (
          <>
            <div className="flex items-center justify-end gap-3">
              <Button variant="ghost" onClick={state.reload}>{admin.refresh}</Button>
            </div>
            <Now now={d.now} />

            <section className="grid grid-cols-2 gap-3 lg:grid-cols-5" aria-label="Key numbers">
              <Stat label={k.requests.label} hint={k.requests.hint} value={num(o.requests)} />
              <Stat label={k.errorRate.label} hint={k.errorRate.hint} value={pct(o.errorRate)} note={`${num(o.errors5xx)} errors`} />
              <Stat label={k.median.label} hint={k.median.hint} value={ms(o.medianMs)} />
              <Stat label={k.p95.label} hint={k.p95.hint} value={ms(o.p95Ms)} />
              <Stat label={k.slow.label} hint={k.slow.hint} value={num(o.slowRequests)} />
            </section>
            <p className="-mt-3 text-sm text-muted">{d.note}</p>
            {overloaded && <p role="status" className="rounded-md bg-warn-soft px-3 py-2 text-sm text-warn">{copy.loopWarn}</p>}

            <div className="grid gap-4 lg:grid-cols-2">
              <Card>
                <LineChart
                  title={copy.charts.speedTitle}
                  data={days}
                  series={[
                    { key: 'medianMs', label: copy.charts.median, color: BLUE },
                    { key: 'p95Ms', label: copy.charts.p95, color: TEAL, dash: '5 4' },
                  ]}
                  empty={admin.empty}
                />
              </Card>
              <Card>
                <LineChart title={copy.charts.errorsTitle} data={days} series={[{ key: 'errors5xx', label: copy.charts.errors, color: BLUE }]} empty={admin.empty} />
              </Card>
              <Card>
                <LineChart
                  title={copy.charts.memoryTitle}
                  data={system}
                  series={[
                    { key: 'avgRssMb', label: copy.charts.avgRss, color: BLUE },
                    { key: 'maxRssMb', label: copy.charts.maxRss, color: TEAL, dash: '5 4' },
                  ]}
                  empty={admin.empty}
                />
              </Card>
              <Card>
                <LineChart
                  title={copy.charts.loadTitle}
                  data={system}
                  series={[
                    { key: 'peakSockets', label: copy.charts.peakSockets, color: BLUE },
                    { key: 'peakContests', label: copy.charts.peakContests, color: TEAL, dash: '5 4' },
                  ]}
                  empty={admin.empty}
                />
              </Card>
            </div>

            <Section title={copy.routes.title}>
              <Table
                rows={d.slowestRoutes}
                rowKey={(row) => row.route}
                empty={copy.routes.empty}
                columns={[
                  { key: 'route', label: copy.routes.columns.route, render: (row) => <code className="font-mono text-xs">{row.route}</code> },
                  { key: 'requests', label: copy.routes.columns.requests, align: 'right', render: (row) => num(row.requests) },
                  { key: 'medianMs', label: copy.routes.columns.median, align: 'right', render: (row) => ms(row.medianMs) },
                  { key: 'p95Ms', label: copy.routes.columns.p95, align: 'right', render: (row) => ms(row.p95Ms) },
                  { key: 'errors5xx', label: copy.routes.columns.errors, align: 'right', render: (row) => num(row.errors5xx) },
                ]}
              />
            </Section>

            <div className="grid gap-4 lg:grid-cols-2">
              <Section title={copy.disconnectTitle} note={copy.connections(num(d.sockets.connections))}>
                <HBars items={barItems(d.sockets.disconnectReasons)} color={BLUE} format={num} empty={admin.empty} />
              </Section>
              <Section title={copy.joinFailTitle}>
                <HBars items={barItems(d.sockets.joinFailures, admin.contestants.errorCodes)} color={BLUE} format={num} empty={admin.empty} />
              </Section>
            </div>
          </>
        );
      }}
    </Report>
  );
}
