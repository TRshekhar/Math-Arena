// Horizontal bars for a short list of categories. One colour; the label and the number sit in text, not on the bar.
export default function HBars({ items, color = '#2563EB', format = (n) => String(n), empty = 'Nothing to show.' }) {
  const max = Math.max(1, ...items.map((item) => item.value));
  if (!items.length || items.every((item) => item.value === 0)) return <p className="text-sm text-muted">{empty}</p>;
  return (
    <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
      {items.map((item) => (
        <li key={item.key} className="grid grid-cols-[minmax(80px,38%)_1fr_auto] items-center gap-3 text-sm" title={`${item.label}: ${format(item.value)}`}>
          <span className="truncate">{item.label}</span>
          <span className="h-3 rounded-r-xs bg-alt">
            <span className="block h-full rounded-r-xs" style={{ width: `${(item.value / max) * 100}%`, background: color, minWidth: item.value ? 3 : 0 }} />
          </span>
          <span className="font-mono tabular-nums">{format(item.value)}</span>
        </li>
      ))}
    </ul>
  );
}
