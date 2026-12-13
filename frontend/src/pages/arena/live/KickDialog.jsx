import Dialog from '../../../components/ui/Dialog.jsx';
import Button from '../../../components/ui/Button.jsx';
import { contest } from '../../../content/contest.js';

const copy = contest.live.kick;

// Pick a player to remove from the contest.
export default function KickDialog({ open, onClose, participants, onKick }) {
  return (
    <Dialog open={open} onClose={onClose} title={copy.title} closeLabel={copy.close}>
      {participants.length === 0 ? (
        <p className="text-muted">{copy.empty}</p>
      ) : (
        <ul className="m-0 flex list-none flex-col p-0">
          {participants.map((person) => (
            <li key={person.id} className="flex items-center gap-3 border-b border-line py-2.5 last:border-b-0">
              <span className={`h-8 w-1.5 rounded-xs ${person.team === 2 ? 'bg-rival' : 'bg-action'}`} aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate font-semibold">{person.name}</span>
              <Button size="sm" variant="danger" onClick={() => onKick(person.id)}>{copy.remove}</Button>
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}
