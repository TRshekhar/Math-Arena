const nf = new Intl.NumberFormat('en-IN');
export const num = (n) => (n == null ? '–' : nf.format(n));
// A share between 0 and 1 as a percentage. null means "nothing to measure yet" and shows a dash.
export const pct = (r) => (r == null ? '–' : `${Math.round(r * 1000) / 10}%`);
export const ms = (v) => (v == null ? '–' : v >= 1000 ? `${Math.round(v / 100) / 10} s` : `${v} ms`);
export const mb = (v) => (v == null ? '–' : `${num(v)} MB`);
export const dateTimeText = (iso) => (iso ? new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '–');
export const dateText = (iso) => (iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '–');
// 93784 seconds -> "1 d 2 h", 3700 -> "1 h 1 min"
export function uptimeText(seconds) {
  if (seconds == null) return '–';
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (d) return `${d} d ${h} h`;
  if (h) return `${h} h ${m} min`;
  return `${m} min`;
}
// The reports use `date`; the line chart reads `day`.
export const asDays = (rows) => rows.map((row) => ({ ...row, day: row.date }));
