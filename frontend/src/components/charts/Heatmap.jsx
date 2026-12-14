import { useState } from 'react';

// Weekday (rows) by hour (columns). One hue, light to dark; the number is in the readout and in each cell's label.
export default function Heatmap({ matrix, days, describe }) {
  const [hover, setHover] = useState(null);
  const max = Math.max(1, ...matrix.flat());
  const shade = (n) => (n === 0 ? '#F0F4F8' : `color-mix(in srgb, #1E3A8A ${Math.round(18 + (n / max) * 82)}%, #F0F4F8)`);
  const readout = hover ? describe(days[hover.d], hover.h, matrix[hover.d][hover.h]) : ' ';
  return (
    <div>
      <p className="mb-2 min-h-5 font-mono text-sm" role="status" aria-live="polite">{readout}</p>
      <div className="overflow-x-auto">
        <div className="grid min-w-[560px] gap-[2px]" style={{ gridTemplateColumns: '34px repeat(24, minmax(0, 1fr))' }}>
          <span />
          {Array.from({ length: 24 }, (_, h) => (
            <span key={h} className="text-center font-mono text-[10px] text-muted">{h % 3 === 0 ? h : ''}</span>
          ))}
          {matrix.map((row, d) => (
            <div key={d} className="contents">
              <span className="pr-1 text-right font-mono text-[11px] leading-5 text-muted">{days[d]}</span>
              {row.map((n, h) => (
                <button
                  key={h}
                  type="button"
                  aria-label={describe(days[d], h, n)}
                  onPointerEnter={() => setHover({ d, h })}
                  onFocus={() => setHover({ d, h })}
                  onPointerLeave={() => setHover(null)}
                  onBlur={() => setHover(null)}
                  className="h-5 rounded-[3px] border-0 p-0 outline-offset-1 focus-visible:outline-2 focus-visible:outline-action"
                  style={{ background: shade(n), boxShadow: hover && hover.d === d && hover.h === h ? 'inset 0 0 0 2px #0F172A' : 'none' }}
                />
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
