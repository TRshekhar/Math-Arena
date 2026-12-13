'use strict';
/*
  Grading of written (subjective) answers. Pure functions, no dependencies, so the same file runs in the browser and
  on the backend (the backend copy is the CommonJS version of this file).

  gradeAnswer(given, expected, options) -> { verdict, score, accepted, reason, reasons, review }

    verdict   'exact'   the same after ignoring case, punctuation, accents, spacing and a leading a/an/the
              'near'    right, but written differently: spelling slip, number as words ("seven" for 7), words in a
                        different order, or a few extra words ("it is 7")
              'partial' only some of the key words are there (score between 0 and 1)
              'wrong'   nothing usable, or a number that is not the expected one
              'blank'   nothing was written
    score     0 to 1. exact and near are 1.
    accepted  true for exact and near. This is what a server should count as correct.
    reason    'match' or 'no_match' (same as accepted, for code that expects { accepted, reason })
    reasons   why a near / partial verdict was given: 'numbers', 'spelling', 'word-order', 'extra-words',
              'missing-words', 'long-answer', 'close-spelling'
    review    true when a person should look at it (partial, a very long answer, or a wrong answer that is only
              one slip away from right)

  `expected` can be one answer, an array of accepted answers, or one string with alternatives separated by | or ;
  ("Mumbai | Bombay"). The best match wins.

  options: { numericTolerance: 0 }  how far apart two numbers may be and still match (absolute)
           { strict: true }         smart matching off: only the same words count (case, accents, punctuation, spacing and a
                                    leading a/an/the are still ignored). No number words, spelling slips or word order.
           { fuzzy: true }          set false to turn off spelling tolerance
  English words and Latin spelling only. Other scripts are compared exactly after normalising.
*/

const ONES = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
const TENS = { twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const SCALES = { hundred: 100, thousand: 1e3, lakh: 1e5, lakhs: 1e5, lac: 1e5, lacs: 1e5, million: 1e6, crore: 1e7, crores: 1e7, billion: 1e9 };
const DIGIT_WORDS = ONES; // for "three point one four"
const ARTICLES = new Set(['a', 'an', 'the']);
const FILLER = new Set(['a', 'an', 'the', 'of', 'and', 'is', 'are', 'was', 'were', 'in', 'on', 'at', 'to', 'it', 'its', 'this', 'that', 'for', 'by', 'with', 'be', 'as']);
const isNum = (t) => /^-?\d+(\.\d+)?$/.test(t);
const isWordPart = (t) => t in ONES || t in TENS || t in SCALES;

function normalise(text) {
  return String(text ?? '')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[₹$€£]/g, ' ')
    .replace(/(\d)\s*%/g, '$1 ')
    .replace(/(\d),(?=\d{2,3}(?!\d))/g, '$1') // 1,000 and 1,00,000
    .replace(/(^|[\s(])[-−](?=\d)/g, '$1minus ')
    .replace(/[’'`]/g, '')
    .replace(/(?<!\d)\.|\.(?!\d)/g, ' ')
    .replace(/(?<!\d)\/|\/(?!\d)/g, ' ')
    .replace(/[^\p{L}\p{N}\s./]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const tokens = (norm) => (norm ? norm.split(' ') : []);
const dropArticles = (list) => list.filter((t) => !ARTICLES.has(t));

// Reads a number starting at list[i]: { value: '21', next } or null.
function readNumber(list, i) {
  const t = list[i];
  if (t === undefined) return null;
  let value = null;
  let next = i + 1;
  if (isNum(t)) {
    value = Number(t);
    if (list[next] in SCALES && list[next] !== 'hundred' ? true : list[next] === 'hundred') {
      value *= SCALES[list[next]];
      next += 1;
    }
  } else if (isWordPart(t) || (t === 'a' && list[i + 1] in SCALES)) {
    let total = 0;
    let current = 0;
    let j = i;
    let seen = false;
    if (list[j] === 'a') { current = 1; j += 1; }
    for (; j < list.length; j += 1) {
      const w = list[j];
      if (w in ONES) { current += ONES[w]; seen = true; }
      else if (w in TENS) { current += TENS[w]; seen = true; }
      else if (w === 'hundred') { current = (current || 1) * 100; seen = true; }
      else if (w in SCALES) { total += (current || 1) * SCALES[w]; current = 0; seen = true; }
      else if (w === 'and' && seen && (list[j + 1] in ONES || list[j + 1] in TENS)) continue;
      else break;
    }
    if (!seen && current === 0) return null;
    value = total + current;
    next = j;
  } else {
    return null;
  }
  // "three point one four" -> 3.14
  if (list[next] === 'point' && (list[next + 1] in DIGIT_WORDS || isNum(list[next + 1] ?? ''))) {
    let digits = '';
    let k = next + 1;
    while (k < list.length && ((list[k] in DIGIT_WORDS && ONES[list[k]] < 10) || /^\d$/.test(list[k]))) { digits += list[k] in DIGIT_WORDS ? ONES[list[k]] : list[k]; k += 1; }
    if (digits) { value = Number(`${value}.${digits}`); next = k; }
  }
  return { value: String(value), next };
}

// Turns number words and digits into one form: ["twenty", "one"] -> ["21"].
function numberise(list) {
  const out = [];
  for (let i = 0; i < list.length; ) {
    let neg = false;
    let at = i;
    if ((list[i] === 'minus' || list[i] === 'negative') && readNumber(list, i + 1)) { neg = true; at = i + 1; }
    const read = readNumber(list, at);
    if (read) { out.push((neg ? '-' : '') + read.value); i = read.next; } else { out.push(list[i]); i += 1; }
  }
  return out;
}

const lower = (x, y) => (y[0] < x[0] || (y[0] === x[0] && y[1] < x[1]) ? y : x);

// Edits (insert, delete, swap two neighbours, replace) and how many of them were replacements.
function editInfo(a, b) {
  const n = a.length;
  const m = b.length;
  const E = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  const S = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = 0; i <= n; i += 1) E[i][0] = i;
  for (let j = 0; j <= m; j += 1) E[0][j] = j;
  for (let i = 1; i <= n; i += 1) {
    for (let j = 1; j <= m; j += 1) {
      const same = a[i - 1] === b[j - 1];
      let best = [E[i - 1][j - 1] + (same ? 0 : 1), S[i - 1][j - 1] + (same ? 0 : 1)];
      best = lower(best, [E[i - 1][j] + 1, S[i - 1][j]]);
      best = lower(best, [E[i][j - 1] + 1, S[i][j - 1]]);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) best = lower(best, [E[i - 2][j - 2] + 1, S[i - 2][j - 2]]);
      [E[i][j], S[i][j]] = best;
    }
  }
  return { edits: E[n][m], subs: S[n][m] };
}

// How many slips a word of this length may have. Short words get none (Iran / Iraq). Two slips are only allowed in
// long words, because in a medium one they can turn it into another word (Austria / Australia, Slovenia / Slovakia),
// and two replaced letters are never accepted below 15 letters.
function allowance(length) {
  if (length <= 4) return { edits: 0, subs: 0 };
  if (length <= 10) return { edits: 1, subs: 1 };
  if (length <= 14) return { edits: 2, subs: 1 };
  return { edits: 3, subs: 2 };
}

const letters = (t) => /^\p{L}+$/u.test(t) && /^[a-z]+$/.test(t);

// 'ok' within the allowance, 'close' one slip beyond it, or 'no'.
function typoFit(given, expected) {
  if (!letters(given) || !letters(expected)) return 'no';
  const allowed = allowance(expected.length);
  if (Math.abs(given.length - expected.length) > allowed.edits + 1) return 'no';
  const { edits, subs } = editInfo(given, expected);
  if (edits === 0) return 'ok';
  if (expected.length >= 5 && edits <= allowed.edits && subs <= allowed.subs) return 'ok';
  if (expected.length >= 5 && edits <= allowed.edits + 1) return 'close';
  return 'no';
}

const sameNumber = (a, b, tolerance) => isNum(a) && isNum(b) && Math.abs(Number(a) - Number(b)) <= tolerance + 1e-9;

function gradeOne(given, expected, options) {
  const tolerance = Number(options.numericTolerance) || 0;
  const fuzzy = options.fuzzy !== false;
  const gNorm = normalise(given);
  const eNorm = normalise(expected);
  if (!gNorm) return { verdict: 'blank', score: 0, accepted: false, reasons: [], review: false };
  if (!eNorm) return { verdict: 'wrong', score: 0, accepted: false, reasons: [], review: false };
  const strict = options.strict === true;

  const gPlain = dropArticles(tokens(gNorm));
  const ePlain = dropArticles(tokens(eNorm));
  if (gPlain.join(' ') === ePlain.join(' ')) return { verdict: 'exact', score: 1, accepted: true, reasons: [], review: false };
  if (strict) return { verdict: 'wrong', score: 0, accepted: false, reasons: [], review: false };

  const g = dropArticles(numberise(tokens(gNorm)));
  const e = dropArticles(numberise(tokens(eNorm)));
  const numbersChanged = g.join(' ') !== gPlain.join(' ') || e.join(' ') !== ePlain.join(' ');
  if (g.join(' ') === e.join(' ')) return { verdict: 'near', score: 1, accepted: true, reasons: ['numbers'], review: false };

  // Pair every expected word with one of the given words: identical words first, then spelling slips.
  const usedG = new Set();
  const pair = new Array(e.length).fill(-1);
  let spelling = false;
  let closeMiss = false;
  e.forEach((et, ei) => {
    const gi = g.findIndex((gt, i) => !usedG.has(i) && (gt === et || sameNumber(gt, et, tolerance)));
    if (gi >= 0) { pair[ei] = gi; usedG.add(gi); }
  });
  e.forEach((et, ei) => {
    if (pair[ei] >= 0) return;
    let bestIndex = -1;
    let bestEdits = 99;
    g.forEach((gt, i) => {
      if (usedG.has(i) || isNum(gt) || isNum(et)) return;
      const fit = typoFit(gt, et);
      if (fit === 'close') closeMiss = true;
      if (fuzzy && fit === 'ok') {
        const { edits } = editInfo(gt, et);
        if (edits < bestEdits) { bestEdits = edits; bestIndex = i; }
      }
    });
    if (bestIndex >= 0) { pair[ei] = bestIndex; usedG.add(bestIndex); spelling = true; }
  });

  const matched = pair.filter((p) => p >= 0).length;
  const reasons = [];

  // A number that is expected but missing makes the answer wrong, however many words match.
  const missedNumber = e.some((et, ei) => pair[ei] < 0 && isNum(et));
  if (missedNumber) return { verdict: 'wrong', score: 0, accepted: false, reasons: [], review: false };

  if (matched === e.length) {
    const extras = g.length - matched;
    const order = pair.filter((p) => p >= 0);
    const ordered = order.every((p, i) => i === 0 || p > order[i - 1]);
    if (numbersChanged) reasons.push('numbers');
    if (spelling) reasons.push('spelling');
    if (!ordered) reasons.push('word-order');
    if (extras > Math.max(2, e.length)) return { verdict: 'partial', score: 0.5, accepted: false, reasons: ['long-answer'], review: true };
    if (extras > 0) reasons.push('extra-words');
    return { verdict: 'near', score: 1, accepted: true, reasons, review: false };
  }

  // Some of the key words are there. Small words do not count towards the share.
  const content = e.map((et, ei) => ({ et, ei })).filter(({ et }) => !FILLER.has(et));
  const pool = content.length ? content : e.map((et, ei) => ({ et, ei }));
  const share = pool.filter(({ ei }) => pair[ei] >= 0).length / pool.length;
  if (share >= 0.5 && matched > 0) {
    return { verdict: 'partial', score: Math.min(0.9, Math.round(share * 100) / 100), accepted: false, reasons: spelling ? ['missing-words', 'spelling'] : ['missing-words'], review: true };
  }
  if (e.length === 1 && closeMiss) return { verdict: 'wrong', score: 0, accepted: false, reasons: ['close-spelling'], review: true };
  return { verdict: 'wrong', score: 0, accepted: false, reasons: [], review: false };
}

const RANK = { exact: 4, near: 3, partial: 2, wrong: 1, blank: 0 };

function splitAlternatives(expected) {
  if (Array.isArray(expected)) return expected.map(String);
  return String(expected ?? '').split(/\s*[|;]\s*|\s+\/\s+/).filter((part) => part.trim() !== '');
}

function gradeAnswer(given, expected, options = {}) {
  const alternatives = splitAlternatives(expected);
  const best = alternatives.length
    ? alternatives.map((alt) => gradeOne(given, alt, options)).reduce((top, next) => (next.score > top.score || (next.score === top.score && RANK[next.verdict] > RANK[top.verdict]) ? next : top))
    : gradeOne(given, '', options);
  return { ...best, reason: best.accepted ? 'match' : 'no_match' };
}

// Marks to suggest out of `max`, rounded to `step` (0.5 by default). Accepted answers get the full marks.
function suggestMarks(result, max, step = 0.5) {
  const top = Number(max) || 0;
  if (!result || top <= 0) return 0;
  if (result.accepted) return top;
  const raw = Math.round((result.score * top) / step) * step;
  return Math.max(0, Math.min(top, raw));
}

module.exports = { gradeAnswer, suggestMarks, splitAlternatives, normalise };
