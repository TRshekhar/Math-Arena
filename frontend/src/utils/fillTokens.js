import { site, requiredFields } from '../config/site';
import { formatDate, ISO_DAY } from './formatDate';

const TOKEN = /\{\{\s*([\w.]+)\s*\}\}/g;

function lookup(path) {
  return path.split('.').reduce((obj, key) => (obj == null ? undefined : obj[key]), site);
}

export function isUnset(value) {
  return value === undefined || value === null || (typeof value === 'string' && value.trim() === '');
}

/*
  Replaces tokens such as {{operator.name}} with values from config/site.js.
  A missing value becomes a visible "[add path]" marker so nothing ships blank.
*/
export function fillTokens(text) {
  if (typeof text !== 'string') return text;
  return text.replace(TOKEN, (_, path) => {
    const value = lookup(path);
    if (isUnset(value)) return `[add ${path}]`;
    return ISO_DAY.test(String(value)) ? formatDate(value) : String(value);
  });
}

// True when every token in the text has a value.
export function isComplete(text) {
  if (typeof text !== 'string') return true;
  return Array.from(text.matchAll(TOKEN)).every((m) => !isUnset(lookup(m[1])));
}

// Required legal fields that are still empty.
export function pendingFields() {
  return requiredFields.filter((path) => isUnset(lookup(path)));
}
