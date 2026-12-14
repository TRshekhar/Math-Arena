import { useEffect, useRef, useState } from 'react';

/*
  A small line chart with no dependencies. series: [{ key, label, color, dash }], data: [{ day, ...values }].
  Hover or focus shows every series at that day. A second series is dashed as well as coloured, so colour is never the only cue.
*/
const H = 220;
const PAD = { top: 12, right: 12, bottom: 26, left: 36 };

function niceMax(value) {
  if (value <= 4) return 4;
  const pow = 10 ** Math.floor(Math.log10(value));
  return ([1, 2, 4, 5, 10].map((m) => m * pow).find((c) => c >= value)) || 10 * pow;
}
const dayLabel = (day) => {
  const [, m, d] = day.split('-');
  return `${Number(d)}/${Number(m)}`;
};
const longDay = (day) => new Date(`${day}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

export default function LineChart({ title, series, data, empty = 'No data in this period.' }) {
  const box = useRef(null);
  const [width, setWidth] = useState(640);
  const [hover, setHover] = useState(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    const read = () => setWidth(Math.max(280, Math.round(el.clientWidth)));
    read();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const total = data.reduce((sum, row) => sum + series.reduce((s, line) => s + (row[line.key] || 0), 0), 0);
  const maxValue = Math.max(1, ...data.flatMap((row) => series.map((line) => row[line.key] || 0)));
  const top = niceMax(maxValue);
  const innerW = width - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const x = (i) => PAD.left + (data.length <= 1 ? innerW / 2 : (i / (data.length - 1)) * innerW);
  const y = (v) => PAD.top + innerH - (v / top) * innerH;
  const ticks = [0, 0.5, 1].map((f) => Math.round(top * f * 10) / 10);
  const labelEvery = Math.max(1, Math.ceil(data.length / Math.max(2, Math.floor(innerW / 70))));

  const pick = (clientX) => {
    const rect = box.current.getBoundingClientRect();
    const rel = clientX - rect.left - PAD.left;
    const i = Math.round((rel / innerW) * (data.length - 1));
    setHover(Math.max(0, Math.min(data.length - 1, i)));
  };

  const row = hover == null ? null : data[hover];
  const tipLeft = hover == null ? 0 : Math.min(Math.max(x(hover) - 70, 0), width - 150);

  return (
    <figure className="m-0">
      <figcaption className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <span className="font-semibold">{title}</span>
        {series.length > 1 && (
          <span className="flex flex-wrap gap-3 text-sm text-muted">
            {series.map((line) => (
              <span key={line.key} className="inline-flex items-center gap-1.5">
                <svg width="22" height="8" aria-hidden="true"><line x1="0" y1="4" x2="22" y2="4" stroke={line.color} strokeWidth="2" strokeDasharray={line.dash || undefined} strokeLinecap="round" /></svg>
                {line.label}
              </span>
            ))}
          </span>
        )}
      </figcaption>
      <div ref={box} className="relative">
        {total === 0 ? (
          <p className="grid h-[220px] place-items-center rounded-md bg-alt text-sm text-muted">{empty}</p>
        ) : (
          <>
            <svg
              width={width}
              height={H}
              role="img"
              aria-label={`${title}. ${series.map((l) => `${l.label} total ${data.reduce((s, r) => s + (r[l.key] || 0), 0)}`).join(', ')}.`}
              tabIndex={0}
              onPointerMove={(e) => pick(e.clientX)}
              onPointerLeave={() => setHover(null)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowRight') setHover((h) => Math.min(data.length - 1, (h ?? -1) + 1));
                else if (e.key === 'ArrowLeft') setHover((h) => Math.max(0, (h ?? data.length) - 1));
                else if (e.key === 'Escape') setHover(null);
              }}
              onBlur={() => setHover(null)}
              className="block touch-pan-y focus-visible:outline-2 focus-visible:outline-action"
            >
              {ticks.map((t) => (
                <g key={t}>
                  <line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} stroke="#D6DEE8" strokeWidth="1" strokeDasharray={t === 0 ? undefined : '2 4'} />
                  <text x={PAD.left - 6} y={y(t) + 4} textAnchor="end" fontSize="11" fill="#475569" fontFamily="IBM Plex Mono, monospace">{t}</text>
                </g>
              ))}
              {data.map((d, i) => (i % labelEvery === 0 ? (
                <text key={d.day} x={x(i)} y={H - 6} textAnchor="middle" fontSize="11" fill="#475569" fontFamily="IBM Plex Mono, monospace">{dayLabel(d.day)}</text>
              ) : null))}
              {series.map((line) => (
                <polyline
                  key={line.key}
                  fill="none"
                  stroke={line.color}
                  strokeWidth="2"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  strokeDasharray={line.dash || undefined}
                  points={data.map((d, i) => `${x(i)},${y(d[line.key] || 0)}`).join(' ')}
                />
              ))}
              {hover != null && (
                <g pointerEvents="none">
                  <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={PAD.top + innerH} stroke="#94A3B8" strokeWidth="1" />
                  {series.map((line) => (
                    <circle key={line.key} cx={x(hover)} cy={y(row[line.key] || 0)} r="4" fill={line.color} stroke="#fff" strokeWidth="2" />
                  ))}
                </g>
              )}
            </svg>
            {row && (
              <div className="pointer-events-none absolute top-1 z-10 w-[150px] rounded-md border border-line bg-surface px-3 py-2 text-sm shadow-md" style={{ left: tipLeft }} role="status">
                <p className="text-xs text-muted">{longDay(row.day)}</p>
                {series.map((line) => (
                  <p key={line.key} className="mt-1 flex items-center gap-2">
                    <svg width="14" height="6" aria-hidden="true"><line x1="0" y1="3" x2="14" y2="3" stroke={line.color} strokeWidth="2" strokeDasharray={line.dash || undefined} /></svg>
                    <strong className="font-mono tabular-nums">{row[line.key] || 0}</strong>
                    <span className="text-muted">{line.label}</span>
                  </p>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </figure>
  );
}
