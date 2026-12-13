import { useEffect, useState } from 'react';
import Dialog from '../../../components/ui/Dialog.jsx';
import Button from '../../../components/ui/Button.jsx';
import { contest } from '../../../content/contest.js';

const copy = contest.live.hands;
const teamTone = (team) => (team === 2 ? 'bg-rival' : team === 1 ? 'bg-action' : 'bg-ink');

// Everyone who has raised a hand. Raised ones come first (oldest first), then the ones that were lowered,
// shown quieter with who lowered them.
export default function HandsDialog({ open, onClose, hands, names, onLower, onLowerAll }) {
  const [, tick] = useState(0);
  useEffect(() => {
    if (!open) return undefined;
    const id = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, [open]);

  const raised = hands.filter((h) => h.state === 'raised').sort((a, b) => a.raisedAt - b.raisedAt);
  const lowered = hands.filter((h) => h.state !== 'raised').sort((a, b) => (b.loweredAt || 0) - (a.loweredAt || 0));
  const ago = (at) => copy.ago(Math.max(0, Math.round((Date.now() - at) / 1000)));
  const team = (hand) => (names?.[hand.team - 1] ? `${names[hand.team - 1]} · ` : '');

  return (
    <Dialog open={open} onClose={onClose} title={copy.title} closeLabel={contest.live.kick.close}>
      {hands.length === 0 ? (
        <p className="text-muted">{copy.empty}</p>
      ) : (
        <div className="flex flex-col gap-4">
          {raised.length > 0 && (
            <ul className="m-0 flex list-none flex-col gap-2 p-0">
              {raised.map((hand) => (
                <li key={hand.participantId} className={`flex items-center justify-between gap-3 rounded-md px-3 py-2.5 text-white ${teamTone(hand.team)}`}>
                  <div className="min-w-0">
                    <p className="truncate font-semibold">✋ {hand.name}</p>
                    <p className="truncate text-sm opacity-90">{team(hand)}{hand.message || copy.noMessage} · {ago(hand.raisedAt)}</p>
                  </div>
                  <button type="button" onClick={() => onLower(hand.participantId)} className="shrink-0 rounded-xs bg-white px-3 py-1.5 text-sm font-semibold text-ink hover:bg-alt">{copy.lower}</button>
                </li>
              ))}
            </ul>
          )}
          {raised.length > 1 && <div className="flex justify-end"><Button variant="ghost" size="sm" onClick={onLowerAll}>{copy.lowerAll}</Button></div>}
          {lowered.length > 0 && (
            <div>
              <p className="mb-2 font-mono text-xs font-semibold tracking-[0.14em] text-muted">{copy.loweredHeading}</p>
              <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
                {lowered.map((hand) => (
                  <li key={hand.participantId} className="flex items-center gap-3 rounded-md border border-line bg-alt px-3 py-2 text-sm">
                    <span className={`h-3 w-3 shrink-0 rounded-full ${teamTone(hand.team)}`} aria-hidden="true" />
                    <span className="min-w-0 flex-1 truncate"><b>{hand.name}</b> · {copy.lowered[hand.loweredBy] || copy.lowered.player}</span>
                    <span className="shrink-0 text-muted">{hand.loweredAt ? ago(hand.loweredAt) : ''}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </Dialog>
  );
}
