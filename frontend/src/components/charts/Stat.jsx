import Chip from '../ui/Chip.jsx';
import { admin } from '../../content/admin.js';

// One headline number with its change against the period before. `delta` is a percent or null.
// `points` is used for numbers that are already percentages: the change is then in percentage points, not percent.
export default function Stat({ label, value, hint, delta, points, note }) {
  const change = points !== undefined ? points : delta;
  const tone = change == null || change === 0 ? 'neutral' : change > 0 ? 'success' : 'warn';
  return (
    <div className="flex min-w-0 flex-col gap-1.5 rounded-lg border border-line bg-surface p-4" title={hint}>
      <span className="label-caps text-muted">{label}</span>
      <span className="font-display text-3xl font-extrabold tabular-nums leading-none">{value}</span>
      <span className="flex flex-wrap items-center gap-2 text-xs text-muted">
        {points !== undefined ? <Chip tone={tone}>{admin.vsPriorPoints(points)}</Chip> : delta !== undefined && <Chip tone={tone}>{admin.vsPrior(delta)}</Chip>}
        {note}
      </span>
    </div>
  );
}
