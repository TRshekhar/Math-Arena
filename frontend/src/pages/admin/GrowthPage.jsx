import { useOutletContext } from 'react-router-dom';
import Stat from '../../components/charts/Stat.jsx';
import LineChart from '../../components/charts/LineChart.jsx';
import Card from '../../components/ui/Card.jsx';
import { useApi } from '../../hooks/useApi';
import { getGrowth } from '../../services/admin';
import { admin } from '../../content/admin.js';
import { num, pct, asDays } from '../../utils/adminFormat';
import { Report, Section, Definitions, BLUE, TEAL } from './parts.jsx';

const copy = admin.growth;

// One cell of the retention table. Darker = a larger share came back. A week that has not happened yet is blank.
function Cell({ cell, size, max }) {
  if (!cell) return <td className="px-2 py-1.5 text-center text-muted">–</td>;
  const dark = max > 0 ? cell.rate / max : 0;
  const shade = `color-mix(in srgb, #1E3A8A ${Math.round(12 + dark * 88)}%, #F0F4F8)`;
  return (
    <td className="px-1 py-1" title={copy.retention.cell(cell.active, size, pct(cell.rate))}>
      <span className="block rounded-xs px-1 py-1 text-center font-mono text-xs tabular-nums" style={{ background: shade, color: dark > 0.5 ? '#FFFFFF' : '#0F172A' }}>
        {pct(cell.rate)}
      </span>
    </td>
  );
}

function Retention({ retention }) {
  const r = copy.retention;
  const weeks = Array.from({ length: retention.weeks + 1 }, (_, i) => i);
  const max = Math.max(0, ...retention.cohorts.flatMap((c) => c.weeks.map((w) => (w ? w.rate || 0 : 0))));
  return (
    <Section title={r.title} note={r.intro}>
      {retention.cohorts.length === 0 ? (
        <p className="text-sm text-muted">{r.empty}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-sm">
            <thead>
              <tr>
                <th scope="col" className="px-2 py-2 text-left font-semibold text-muted">{r.cohort}</th>
                <th scope="col" className="px-2 py-2 text-right font-semibold text-muted">{r.size}</th>
                {weeks.map((w) => <th key={w} scope="col" className="px-1 py-2 text-center font-mono text-xs font-semibold text-muted">{r.week(w)}</th>)}
              </tr>
            </thead>
            <tbody>
              {retention.cohorts.map((c) => (
                <tr key={c.cohortWeek}>
                  <th scope="row" className="px-2 py-1.5 text-left font-mono text-xs font-medium">{c.cohortWeek}</th>
                  <td className="px-2 py-1.5 text-right font-mono tabular-nums">{num(c.size)}</td>
                  {weeks.map((w) => <Cell key={w} cell={c.weeks[w]} size={c.size} max={max} />)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Section>
  );
}

export default function GrowthPage() {
  const { range } = useOutletContext();
  const state = useApi(() => getGrowth({ from: range.from, to: range.to }), [range.from, range.to], { key: `admin-growth:${range.from}:${range.to}`, ttl: 60_000 });

  return (
    <Report state={state}>
      {(d) => {
        const k = copy.kpi;
        const sum = (key) => d.daily.reduce((s, row) => s + row[key], 0);
        const now = d.activeNow;
        const days = asDays(d.daily);
        return (
          <>
            <section className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Key numbers">
              <Stat label={k.total.label} hint={k.total.hint} value={num(now.totalUsers)} />
              <Stat label={k.dau.label} hint={k.dau.hint} value={num(now.dau)} note={now.mau > 0 ? copy.stickiness(Math.round((now.dau / now.mau) * 100)) : undefined} />
              <Stat label={k.wau.label} hint={k.wau.hint} value={num(now.wau)} />
              <Stat label={k.mau.label} hint={k.mau.hint} value={num(now.mau)} />
              <Stat label={k.newUsers.label} hint={k.newUsers.hint} value={num(sum('newUsers'))} />
              <Stat label={k.contests.label} hint={k.contests.hint} value={num(sum('contestsCreated'))} />
              <Stat label={k.activation.label} hint={k.activation.hint} value={pct(d.activation.rate)} note={copy.activationNote(d.activation.matured, d.activation.signups)} />
            </section>
            <p className="-mt-3 text-sm text-muted">{copy.activeNote}</p>

            <div className="grid gap-4 lg:grid-cols-2">
              <Card>
                <LineChart title={copy.charts.usersTitle} data={days} series={[{ key: 'newUsers', label: copy.charts.newUsers, color: BLUE }]} empty={admin.empty} />
              </Card>
              <Card>
                <LineChart
                  title={copy.charts.organisersTitle}
                  data={days}
                  series={[
                    { key: 'activeOrganisers', label: copy.charts.organisers, color: BLUE },
                    { key: 'contestsCreated', label: copy.charts.contests, color: TEAL, dash: '5 4' },
                  ]}
                  empty={admin.empty}
                />
              </Card>
            </div>

            <Retention retention={d.retention} />
            <Definitions items={d.definitions} />
          </>
        );
      }}
    </Report>
  );
}
