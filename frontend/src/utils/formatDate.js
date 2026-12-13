const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

// '2026-11-17' -> '17 November 2026'. Other values are returned unchanged.
export function formatDate(value) {
  if (typeof value !== 'string' || !ISO_DAY.test(value)) return value;
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
}

export { ISO_DAY };
