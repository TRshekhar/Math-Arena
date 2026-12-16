import Stat from '../../components/charts/Stat.jsx';
import Chip from '../../components/ui/Chip.jsx';
import Button from '../../components/ui/Button.jsx';
import { useApi } from '../../hooks/useApi';
import { getLive } from '../../services/admin';
import { admin } from '../../content/admin.js';
import { num } from '../../utils/adminFormat';
import { Report, Section, Table, useAutoRefresh } from './parts.jsx';

const copy = admin.live;

export default function LivePage() {
  // Always straight from the server's memory, so no shared cache; refreshed every 10 seconds.
  const state = useApi(getLive, []);
  useAutoRefresh(state.reload, 10);

  return (
    <Report state={state}>
      {(d) => {
        const t = d.totals;
        const time = new Date(d.serverTime).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        return (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted">{copy.auto} {admin.updated(time)}</p>
              <Button variant="ghost" onClick={state.reload}>{admin.refresh}</Button>
            </div>
            <section className="grid grid-cols-2 gap-3 lg:grid-cols-5" aria-label="Right now">
              <Stat label={copy.totals.open} value={num(t.openContests)} />
              <Stat label={copy.totals.running} value={num(t.runningContests)} />
              <Stat label={copy.totals.players} value={num(t.players)} />
              <Stat label={copy.totals.connected} value={num(t.connectedPlayers)} />
              <Stat label={copy.totals.sockets} value={num(t.connectedSockets)} />
            </section>
            <Section>
              <Table
                rows={d.contests}
                rowKey={(row) => row.contestId}
                empty={copy.none}
                columns={[
                  { key: 'title', label: copy.columns.title, render: (row) => <strong className="font-semibold">{row.title}</strong> },
                  { key: 'host', label: copy.columns.host, render: (row) => (row.host?.name ? <span>{row.host.name}<br /><span className="text-xs text-muted">{row.host.email}</span></span> : `#${row.hostId}`) },
                  { key: 'type', label: copy.columns.type, render: (row) => <span>{copy.types[row.type] || row.type}{row.selfPaced && <span className="text-xs text-muted"> · {copy.selfPaced}</span>}</span> },
                  {
                    key: 'state',
                    label: copy.columns.state,
                    render: (row) => (
                      <span className="flex flex-wrap items-center gap-1.5">
                        <Chip tone={row.status === 'live' ? 'success' : 'neutral'}>{copy.phases[row.phase] || row.phase}</Chip>
                        {row.paused && <Chip tone="warn">{copy.paused}</Chip>}
                      </span>
                    ),
                  },
                  { key: 'players', label: copy.columns.players, align: 'right', render: (row) => `${num(row.connectedPlayers)} / ${num(row.players)}` },
                  { key: 'pending', label: copy.columns.waiting, align: 'right', render: (row) => num(row.pending) },
                ]}
              />
            </Section>
          </>
        );
      }}
    </Report>
  );
}
