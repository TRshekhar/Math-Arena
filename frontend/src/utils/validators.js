export function isEmail(value) {
  return /^\S+@\S+\.\S+$/.test(String(value || '').trim());
}

export function initialsOf(name) {
  const letters = String(name || '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0].toUpperCase())
    .join('');
  return letters || 'BB';
}

// 'riya.sharma@example.com' -> 'Riya Sharma'
export function nameFromEmail(email) {
  return String(email || '')
    .split('@')[0]
    .replace(/[._-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
}
