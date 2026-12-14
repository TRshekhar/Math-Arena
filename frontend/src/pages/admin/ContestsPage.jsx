import { useOutletContext } from 'react-router-dom';
import Card from '../../components/ui/Card.jsx';
import { Loading, ErrorBlock } from '../../components/ui/StateBlock.jsx';
import Stat from '../../components/charts/Stat.jsx';
import HBars from '../../components/charts/HBars.jsx';
import Heatmap from '../../components/charts/Heatmap.jsx';
import { useApi } from '../../hooks/useApi';
import { getContestStats } from '../../services/admin';
import { admin } from '../../content/admin.js';
import { num, pct, mins } from '../../utils/adminFormat';

const copy = admin.contests;
const named = (rows, names) => rows.map((r) => ({ key: r.key, label: names[r.key] || r.key, value: r.count }));

export default function ContestsPage() {
  const { range } = useOutletContext();
  const valid = range.from && range.to && range.from <= range.to;
  const data = useApi(() => (valid ? getContestStats({ from: range.from, to: range.to }) : Promise.resolve(null)), [range.from, range.to], { key: `admin-contests:${range.from}:${range.to}`, ttl: 60_000 });

  if (data.loading && !data.data) return <Loading />;
  if (data.error && !data.data) return <ErrorBlock message={data.error} onRetry={data.reload} />;
  const s = data.data;
  if (!s) return null;
  const m = s.metrics;
  const k = admin.kpi;

  return (
    <div className={`flex flex-col gap-6 transition-opacity ${data.loading ? 'opacity-60' : ''}`}>
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Key numbers">
        <Stat label={k.contests.label} hint={k.contests.hint} value={num(m.contestsCompleted)} />
        <Stat label={k.completion.label} hint={k.completion.hint} value={pct(m.completionRate)} />
        <Stat label={copy.abandoned.label} hint={copy.abandoned.hint} value={num(m.contestsAbandoned)} />
        <Stat label={k.avgParticipants.label} hint={k.avgParticipants.hint} value={m.avgParticipants ?? '–'} />
        <Stat label={k.duration.label} hint={k.duration.hint} value={mins(m.avgDurationMinutes)} />
        <Stat label={copy.medianDuration.label} hint={copy.medianDuration.hint} value={mins(s.medianDurationMinutes)} />
        <Stat label={copy.avgQuestions.label} hint={copy.avgQuestions.hint} value={s.avgQuestions ?? '–'} />
        <Stat label="Many-device share" hint="Share of finished contests played on many devices." value={pct(m.multiDeviceShare)} />
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="flex flex-col gap-3"><h2 className="text-lg">{copy.status}</h2><HBars items={named(s.byStatus, copy.statusNames)} format={num} empty={copy.empty} /></Card>
        <Card className="flex flex-col gap-3"><h2 className="text-lg">{copy.type}</h2><HBars items={named(s.byType, copy.typeNames)} format={num} empty={copy.empty} /></Card>
        <Card className="flex flex-col gap-3"><h2 className="text-lg">{copy.device}</h2><HBars items={named(s.byDeviceMode, copy.deviceNames)} format={num} empty={copy.empty} /></Card>
        <Card className="flex flex-col gap-3"><h2 className="text-lg">{copy.buckets}</h2><HBars items={s.participantBuckets.map((b) => ({ key: b.key, label: b.key, value: b.count }))} format={num} empty={copy.empty} /></Card>
      </div>

      <Card className="flex flex-col gap-3">
        <h2 className="text-lg">{copy.heatmap}</h2>
        <p className="text-sm text-muted">{copy.heatmapNote}</p>
        <Heatmap matrix={s.heatmap} days={copy.days} describe={copy.cell} />
      </Card>

      <Card className="flex flex-col gap-3">
        <h2 className="text-lg">{copy.top}</h2>
        {s.topOrganizers.length === 0 ? (
          <p className="text-sm text-muted">{copy.empty}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[480px] border-collapse text-left text-sm">
              <thead><tr>{copy.topCols.map((c, i) => <th key={c} scope="col" className={`label-caps border-b border-line py-2 text-muted ${i ? 'text-right' : ''}`}>{c}</th>)}</tr></thead>
              <tbody className="tabular-nums">
                {s.topOrganizers.map((o) => (
                  <tr key={o.id}>
                    <td className="border-b border-line py-2"><span className="font-semibold">{o.name}</span> <span className="text-muted">{o.email}</span></td>
                    <td className="border-b border-line py-2 text-right font-mono">{num(o.contests)}</td>
                    <td className="border-b border-line py-2 text-right font-mono">{num(o.completed)}</td>
                    <td className="border-b border-line py-2 text-right font-mono">{num(o.participants)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
