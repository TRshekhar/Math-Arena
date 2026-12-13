import { sfx } from '../../../lib/sound';
import { useEffect, useRef, useState } from 'react';
import { contest } from '../../../content/contest.js';

const copy = contest.live.menu;
const SIZE = 64;

const ICONS = {
  menu: <><circle cx="5" cy="12" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="19" cy="12" r="2" /></>,
  board: <path d="M4 20V10h4v10zm6 0V4h4v16zm6 0v-7h4v7z" />,
  skip: <path d="M5 5l9 7-9 7zm10 0h4v14h-4z" />,
  pause: <><rect x="5" y="4" width="5" height="16" rx="1" /><rect x="14" y="4" width="5" height="16" rx="1" /></>,
  play: <path d="M7 4l13 8-13 8z" />,
  kick: <path d="M15 8a3 3 0 11-6 0 3 3 0 016 0zM4 20c0-3.5 3.6-6 8-6 1.4 0 2.7.2 3.8.7L11 19.5V20zm10.4-2.6l1.6-1.6 1.6 1.6 1.6-1.6 1.4 1.4-1.6 1.6 1.6 1.6-1.4 1.4-1.6-1.6-1.6 1.6z" />,
  end: <rect x="5" y="5" width="14" height="14" rx="2" />,
  hand: <path d="M9 11V5.5a1.5 1.5 0 013 0V10h1V4.5a1.5 1.5 0 013 0V10h1V6.5a1.5 1.5 0 013 0V15c0 4-3 7-7 7-3 0-5-1.5-6.5-4L4 13.5a1.5 1.5 0 012.3-1.9L9 14z" />,
  minimise: <path d="M5 17h14v3H5zM8 5l4 8 4-8z" />,
  flag: <path d="M6 3h2v18H6zM9 4h10l-2.5 4L19 12H9z" />,
};
const SOUND_FOR = { pause: 'off', play: 'on', end: 'end', hands: 'tap', reports: 'tap', board: 'tap', skip: 'tap', kick: 'tap', minimise: 'tap' };
const Icon = ({ name, size = 22 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">{ICONS[name]}</svg>
);


/*
  The quick ball: a round button that can be dragged anywhere on screen. A tap opens its menu.
  Menu: kick a player, skip the question, pause or resume the battle, see the leaderboard.
*/
export default function QuickBall({ paused, canSkip, showBoard = true, showSkip = true, canPause = true, hands = 0, reports = 0, onReports, popup = null, onPopupView, onPopupClose, onHands, onMinimise, onKick, onSkip, onPause, onBoard, onEnd }) {
  const [pos, setPos] = useState(() => ({ x: Math.max(8, window.innerWidth - SIZE - 20), y: Math.max(8, window.innerHeight - SIZE - 120) }));
  const [open, setOpen] = useState(false);
  const [last, setLast] = useState('menu'); // the option chosen last; its icon is shown on the ball
  const drag = useRef(null);

  // Keep it on screen when the window changes size.
  useEffect(() => {
    const fit = () => setPos((p) => ({ x: Math.min(p.x, window.innerWidth - SIZE - 8), y: Math.min(p.y, window.innerHeight - SIZE - 8) }));
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);

  const down = (event) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { sx: event.clientX, sy: event.clientY, ox: pos.x, oy: pos.y, moved: false };
  };
  const move = (event) => {
    const d = drag.current;
    if (!d) return;
    const dx = event.clientX - d.sx;
    const dy = event.clientY - d.sy;
    if (Math.abs(dx) + Math.abs(dy) > 5) d.moved = true;
    if (d.moved) {
      setPos({
        x: Math.max(8, Math.min(window.innerWidth - SIZE - 8, d.ox + dx)),
        y: Math.max(8, Math.min(window.innerHeight - SIZE - 8, d.oy + dy)),
      });
    }
  };
  const up = () => {
    const d = drag.current;
    drag.current = null;
    if (d && !d.moved) setOpen((value) => !value);
  };

  const item = (id, icon, label, action, disabled, danger) => (
    <button
      type="button"
      disabled={disabled}
      onClick={() => { setOpen(false); setLast(icon); sfx.play(SOUND_FOR[id] || 'tap'); action(); }}
      className={`flex h-11 items-center gap-3 whitespace-nowrap rounded-md border bg-surface px-4 text-left text-sm font-semibold shadow-[0_6px_18px_rgba(15,23,42,.15)] hover:bg-alt disabled:opacity-40 ${danger ? 'border-danger text-danger' : 'border-line'}`}
    >
      <Icon name={icon} size={18} />
      {label}
    </button>
  );

  const menuOnLeft = pos.x > window.innerWidth / 2;
  const menuOnTop = pos.y > window.innerHeight / 2;
  const shown = open ? 'close' : paused ? 'pause' : last === 'pause' || last === 'play' ? 'menu' : last;

  return (
    <div className="fixed z-40 touch-none select-none" style={{ left: pos.x, top: pos.y, width: SIZE, height: SIZE }}>
      {open && (
        <div
          className="absolute flex flex-col gap-2"
          style={{ [menuOnLeft ? 'right' : 'left']: SIZE + 10, [menuOnTop ? 'bottom' : 'top']: 0, alignItems: menuOnLeft ? 'flex-end' : 'flex-start' }}
          role="menu"
        >
          {showBoard && item('board', 'board', copy.leaderboard, onBoard)}
          {onHands && item('hands', 'hand', hands ? `${contest.live.hands.menu} (${hands})` : contest.live.hands.menu, onHands)}
          {onReports && item('reports', 'flag', reports ? `${contest.live.test.reportsMenu} (${reports})` : contest.live.test.reportsMenu, onReports)}
          {showSkip && item('skip', 'skip', copy.skip, onSkip, !canSkip)}
          {item(paused ? 'play' : 'pause', paused ? 'play' : 'pause', paused ? copy.resume : copy.pause, onPause, !canPause)}
          {item('kick', 'kick', copy.kick, onKick)}
          {onMinimise && item('minimise', 'minimise', copy.minimise, onMinimise)}
          {item('end', 'end', copy.end, onEnd, false, true)}
        </div>
      )}
      <button
        type="button"
        aria-label={paused ? contest.live.pausedBadge : copy.label}
        aria-expanded={open}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        className={`grid h-full w-full cursor-grab place-items-center rounded-full bg-ink text-white shadow-[0_8px_22px_rgba(15,23,42,.4)] active:cursor-grabbing ${paused && !open ? 'ring-4 ring-warn' : ''}`}
      >
        {shown === 'close' ? <span className="text-lg font-semibold">✕</span> : <Icon name={shown} />}
      </button>
      {hands > 0 && (
        <span className="pointer-events-none absolute -right-1 -top-1 grid h-6 min-w-6 place-items-center rounded-full border-2 border-page bg-warn px-1 text-xs font-bold text-ink">{hands}</span>
      )}
      {popup && !open && (
        <div
          role="status"
          className="absolute flex w-[260px] flex-col gap-2 rounded-md border border-white/60 bg-white/85 p-3 text-sm shadow-[0_12px_32px_rgba(15,23,42,.28)] backdrop-blur-md animate-[bubble-in_.25s_ease-out]"
          style={{ [menuOnLeft ? 'right' : 'left']: SIZE + 10, [menuOnTop ? 'bottom' : 'top']: 0 }}
        >
          <p className="font-semibold">✋ {contest.live.hands.raised(popup.name)}</p>
          <p className="text-muted">{popup.message || contest.live.hands.noMessage}</p>
          <div className="flex gap-2">
            <button type="button" onClick={onPopupView} className="rounded-xs bg-ink px-3 py-1 text-xs font-semibold text-white">{contest.live.hands.view}</button>
            <button type="button" onClick={onPopupClose} className="rounded-xs border border-line bg-white px-3 py-1 text-xs font-semibold">OK</button>
          </div>
        </div>
      )}
    </div>
  );
}
