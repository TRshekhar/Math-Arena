const nf = new Intl.NumberFormat('en-IN');
export const num = (n) => (n == null ? '–' : nf.format(n));
export const pct = (r) => (r == null ? '–' : `${Math.round(r * 1000) / 10}%`);
export const mins = (m) => (m == null ? '–' : `${m} min`);
// Percent change from `before` to `now`; null when there is nothing to compare with.
export const change = (now, before) => (before ? Math.round(((now - before) / before) * 100) : null);
export const dateText = (iso) => (iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '–');
export const dateTimeText = (iso) => (iso ? new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '–');
