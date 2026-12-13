import Dialog from '../../../components/ui/Dialog.jsx';
import { contest } from '../../../content/contest.js';
import { leaderboardRows } from '../../../arena/live/stats';

const copy = contest.live.board;

const TAG_TONE = {
  very_fast: 'bg-success-soft text-success-ink',
  fast: 'bg-success-soft text-success-ink',
  medium: 'bg-alt text-muted',
  slow: 'bg-warn-soft text-warn',
  too_slow: 'bg-danger-soft text-danger',
};

// Every player: correct and wrong answers, how quickly they answer, and their team colour behind the name.
export default function LeaderboardDialog({ open, onClose, stats, participants }) {
  const rows = leaderboardRows(stats, participants);
  return (
    <Dialog open={open} onClose={onClose} title={copy.title} closeLabel={copy.close} wide>
      {rows.length === 0 ? (
        <p className="text-muted">{copy.empty}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] border-collapse text-left">
            <thead>
              <tr className="font-mono text-[11px] tracking-[0.14em] text-muted">
                <th className="py-2 pr-3">#</th>
                <th className="py-2 pr-3">{copy.player}</th>
                <th className="py-2 pr-3 text-right">{copy.score}</th>
                <th className="py-2 pr-3 text-right">{copy.correct}</th>
                <th className="py-2 pr-3 text-right">{copy.wrong}</th>
                <th className="py-2">{copy.speed}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={row.id} className="border-t border-line">
                  <td className="py-2 pr-3 font-mono text-sm text-muted">{index + 1}</td>
                  <td className="py-2 pr-3">
                    <span className={`inline-block rounded-xs px-3 py-1 font-semibold text-white ${row.team === 2 ? 'bg-rival' : 'bg-action'}`}>{row.name}</span>
                  </td>
                  <td className="py-2 pr-3 text-right font-mono font-semibold tabular-nums">{row.score}</td>
                  <td className="py-2 pr-3 text-right font-mono tabular-nums text-success-ink">{row.correct}</td>
                  <td className="py-2 pr-3 text-right font-mono tabular-nums text-danger">{row.wrong}</td>
                  <td className="py-2">
                    {row.tag ? <span className={`rounded-xs px-2 py-0.5 text-xs font-semibold ${TAG_TONE[row.tag.key]}`}>{row.tag.label}</span> : <span className="text-muted">–</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Dialog>
  );
}
