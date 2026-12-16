import { useOutletContext } from 'react-router-dom';
import Stat from '../../components/charts/Stat.jsx';
import LineChart from '../../components/charts/LineChart.jsx';
import HBars from '../../components/charts/HBars.jsx';
import Card from '../../components/ui/Card.jsx';
import { useApi } from '../../hooks/useApi';
import { getContestants } from '../../services/admin';
import { admin } from '../../content/admin.js';
import { num, pct, asDays } from '../../utils/adminFormat';
import { Report, Section, barItems, BLUE, TEAL } from './parts.jsx';

const copy = admin.contestants;
const TEXT_ROWS = (names, counts) => Object.keys(names).map((key) => ({ key, label: names[key], value: counts[key] ?? 0 }));

export default function ContestantsPage() {
  const { range } = useOutletContext();
  const state = useApi(() => getContestants({ from: range.from, to: range.to }), [range.from, range.to], { key: `admin-contestants:${range.from}:${range.to}`, ttl: 60_000 });

  return (
    <Report state={state}>
      {(d) => {
        const k = copy.kpi;
        const t = d.totals;
        const days = asDays(d.daily);
        const failed = barItems(d.join.failedByCode, copy.errorCodes);
        return (
          <>
            <section className="grid grid-cols-2 gap-3 lg:grid-cols-3" aria-label="Key numbers">
              <Stat label={k.players.label} hint={k.players.hint} value={num(t.players)} />
              <Stat label={k.devices.label} hint={k.devices.hint} value={num(t.uniqueDevices)} note={t.players > 0 ? copy.deviceCoverage(num(t.playersWithDeviceId), num(t.players)) : undefined} />
              <Stat label={k.returning.label} hint={k.returning.hint} value={num(t.returningDevices)} note={t.returningShare != null ? `${pct(t.returningShare)} of devices` : undefined} />
              <Stat label={k.join.label} hint={k.join.hint} value={pct(d.join.successRate)} />
              <Stat label={k.completion.label} hint={k.completion.hint} value={pct(d.completion.rate)} />
              <Stat label={k.answered.label} hint={k.answered.hint} value={pct(d.answers.answerRate)} note={`${num(d.answers.given)} of ${num(d.answers.shown)}`} />
            </section>

            <Card>
              <LineChart
                title={copy.charts.playersTitle}
                data={days}
                series={[
                  { key: 'players', label: copy.charts.players, color: BLUE },
                  { key: 'uniqueDevices', label: copy.charts.devices, color: TEAL, dash: '5 4' },
                ]}
                empty={admin.empty}
              />
            </Card>

            <div className="grid gap-4 lg:grid-cols-2">
              <Section title={copy.joinTitle} note={d.note}>
                <HBars items={TEXT_ROWS(copy.joinRows, d.join)} color={BLUE} format={num} empty={admin.empty} />
              </Section>
              <Section title={copy.failedTitle}>
                <HBars items={failed} color={BLUE} format={num} empty={admin.empty} />
              </Section>
              <Section title={copy.completionTitle}>
                <HBars items={TEXT_ROWS(copy.completionRows, d.completion)} color={BLUE} format={num} empty={admin.empty} />
              </Section>
              <Section title={copy.speedTitle}>
                <HBars items={TEXT_ROWS(copy.speedRows, d.answers.speedTags)} color={BLUE} format={num} empty={admin.empty} />
              </Section>
            </div>
          </>
        );
      }}
    </Report>
  );
}
