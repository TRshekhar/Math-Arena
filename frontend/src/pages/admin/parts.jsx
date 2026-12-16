import { useEffect, useRef } from 'react';
import Card from '../../components/ui/Card.jsx';
import { Loading, ErrorBlock } from '../../components/ui/StateBlock.jsx';
import { cn } from '../../utils/cn';
import { admin } from '../../content/admin.js';

export const BLUE = '#2563EB';
export const TEAL = '#0D9488';

// Shows a report's loading and error states, then draws it. The last numbers stay on screen (dimmed) while a newer copy loads.
export function Report({ state, children }) {
  if (state.loading && !state.data) return <Loading />;
  if (state.error && !state.data) return <ErrorBlock message={state.error} onRetry={state.reload} />;
  if (!state.data) return null;
  return (
    <div className={cn('flex flex-col gap-6 transition-opacity', state.loading && 'opacity-60')}>
      {state.error && <ErrorBlock message={state.error} onRetry={state.reload} />}
      {children(state.data)}
    </div>
  );
}

// Calls `reload` every `seconds` while the screen is open (for numbers that must be fresh).
export function useAutoRefresh(reload, seconds) {
  const latest = useRef(reload);
  latest.current = reload;
  useEffect(() => {
    const id = setInterval(() => latest.current(), seconds * 1000);
    return () => clearInterval(id);
  }, [seconds]);
}

// A card with a heading and an optional line under it.
export function Section({ title, note, children, className }) {
  return (
    <Card className={cn('flex flex-col gap-3', className)}>
      {(title || note) && (
        <div>
          {title && <h2 className="text-lg">{title}</h2>}
          {note && <p className="mt-1 text-sm text-muted">{note}</p>}
        </div>
      )}
      {children}
    </Card>
  );
}

// "How these are counted": the server's own definitions, hidden until opened.
export function Definitions({ items }) {
  const rows = Object.values(items || {});
  if (!rows.length) return null;
  return (
    <details className="rounded-lg border border-line bg-surface px-4 py-3 text-sm">
      <summary className="cursor-pointer font-semibold">{admin.how}</summary>
      <ul className="mt-2 flex list-disc flex-col gap-1.5 pl-5 text-muted">
        {rows.map((text) => <li key={text}>{text}</li>)}
      </ul>
    </details>
  );
}

// A plain table that scrolls sideways on a phone. `columns`: [{ key, label, align, render }].
export function Table({ columns, rows, rowKey, empty = admin.empty }) {
  if (!rows.length) return <p className="text-sm text-muted">{empty}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[520px] border-collapse text-sm">
        <thead>
          <tr>
            {columns.map((col) => (
              <th key={col.key} scope="col" className={cn('border-b border-line px-3 py-2 font-semibold text-muted', col.align === 'right' ? 'text-right' : 'text-left')}>{col.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={rowKey ? rowKey(row) : i} className="border-b border-line last:border-0">
              {columns.map((col) => (
                <td key={col.key} className={cn('px-3 py-2 align-top', col.align === 'right' && 'text-right font-mono tabular-nums')}>
                  {col.render ? col.render(row) : row[col.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// { KEY: 3 } -> [{ key, label, value }] largest first, for HBars. `names` maps a key to words; others are shown as written.
export function barItems(counts, names = {}) {
  return Object.entries(counts || {})
    .map(([key, value]) => ({ key, label: names[key] || key.replace(/_/g, ' ').toLowerCase().replace(/^./, (c) => c.toUpperCase()), value }))
    .sort((a, b) => b.value - a.value);
}
