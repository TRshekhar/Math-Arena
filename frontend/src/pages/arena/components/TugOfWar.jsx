import { ropeBalance } from '../../../arena/engine';

// Eight rows of figures pulling on a rope. The rope shifts with the score; the centre flag marks the line.
const BLUE_X = [250, 330, 410];
const RED_X = [790, 870, 950];

function Figure({ x, color, dir }) {
  return (
    <g transform={`translate(${x} 128)`}>
      <circle cx="0" cy="-58" r="12" fill={color} />
      <path d={`M0 -44 L${dir * 16} -4`} stroke={color} strokeWidth="12" strokeLinecap="round" />
      <path d={`M0 -38 L${dir * 46} -14`} stroke={color} strokeWidth="7" strokeLinecap="round" />
      <path d={`M${dir * 16} -4 L${dir * 30} 62 M${dir * 16} -4 L${dir * -2} 62`} stroke={color} strokeWidth="9" strokeLinecap="round" />
    </g>
  );
}

export default function TugOfWar({ scores, total, blueName, redName }) {
  const shift = -ropeBalance(scores, total) * 240;
  const leader = scores.blue === scores.red ? 'level' : scores.blue > scores.red ? blueName : redName;
  return (
    <div className="flex min-h-[120px] flex-1 items-center overflow-hidden rounded-md border border-line bg-alt">
      <svg viewBox="0 0 1200 230" className="block h-full max-h-full w-full" role="img" aria-label={`Tug of war: ${leader === 'level' ? 'level' : `${leader} leads`}`}>
        <rect x="0" y="0" width="300" height="230" fill="#1E3A8A" fillOpacity="0.08" />
        <rect x="900" y="0" width="300" height="230" fill="#8E1B27" fillOpacity="0.08" />
        <line x1="300" y1="0" x2="300" y2="230" stroke="#1E3A8A" strokeOpacity="0.35" strokeWidth="2" strokeDasharray="6 6" />
        <line x1="900" y1="0" x2="900" y2="230" stroke="#8E1B27" strokeOpacity="0.35" strokeWidth="2" strokeDasharray="6 6" />
        <line x1="600" y1="0" x2="600" y2="230" stroke="#94A3B8" strokeWidth="2" />
        <line x1="0" y1="190" x2="1200" y2="190" stroke="#CBD5E1" strokeWidth="2" />
        <text x="16" y="28" fontFamily="IBM Plex Mono, monospace" fontSize="12" fontWeight="600" letterSpacing="2" fill="#1E3A8A">
          {blueName.toUpperCase()} ZONE
        </text>
        <text x="1184" y="28" textAnchor="end" fontFamily="IBM Plex Mono, monospace" fontSize="12" fontWeight="600" letterSpacing="2" fill="#8E1B27">
          {redName.toUpperCase()} ZONE
        </text>
        <g style={{ transform: `translateX(${shift}px)`, transition: 'transform 700ms cubic-bezier(.2,.8,.2,1)' }}>
          <line x1="80" y1="118" x2="1120" y2="118" stroke="#64748B" strokeWidth="5" />
          <rect x="590" y="104" width="20" height="28" fill="#0F172A" />
          {BLUE_X.map((x, i) => <Figure key={x} x={x} color={i === 1 ? '#2F4FAE' : '#1E3A8A'} dir={1} />)}
          {RED_X.map((x, i) => <Figure key={x} x={x} color={i === 1 ? '#B0303D' : '#8E1B27'} dir={-1} />)}
        </g>
      </svg>
    </div>
  );
}
