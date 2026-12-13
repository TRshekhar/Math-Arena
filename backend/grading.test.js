// Run with: node grading.test.js
const assert = require('node:assert/strict');
const { gradeAnswer: g, suggestMarks, normalise } = require('./utils/grading');
const target = './utils/grading.js';
let n = 0;
const is = (given, expected, verdict, opts, reason) => {
  const r = g(given, expected, opts);
  assert.equal(r.verdict, verdict, `${JSON.stringify(given)} vs ${JSON.stringify(expected)} -> ${r.verdict} (${r.reasons}) expected ${verdict}`);
  if (reason) assert.ok(r.reasons.includes(reason), `${given} vs ${expected}: reasons ${r.reasons} lack ${reason}`);
  assert.equal(r.accepted, verdict === 'exact' || verdict === 'near'); n += 1;
};
// numbers as words and digits
is('seven', '7', 'near', {}, 'numbers'); is('7', 'seven', 'near'); is(' Seven. ', '7', 'near');
is('twenty-one', '21', 'near'); is('twenty one', '21', 'near'); is('one hundred and five', '105', 'near'); is('a hundred', '100', 'near');
is('two lakh fifty thousand', '250000', 'near'); is('1,00,000', 'one lakh', 'near'); is('1,000', 'one thousand', 'near'); is('2.5', 'two point five', 'near'); is('three point one four', '3.14', 'near');
is('minus five', '-5', 'near'); is('-5', 'negative five', 'near'); is('₹500', '500', 'exact'); is('50%', '50', 'exact'); is('7.0', '7', 'near'); is('5 lakh', '500000', 'near'); is('2 million', 'two million', 'near');
is('8', '7', 'wrong'); is('seventeen', '7', 'wrong'); is('70', '7', 'wrong'); is('seventy', '7', 'wrong'); is('six', 'seven', 'wrong'); is('one hundred', '1000', 'wrong');
is('7.05', '7', 'near', { numericTolerance: 0.1 }); is('7.5', '7', 'wrong', { numericTolerance: 0.1 });
// spelling
is('Mahatma Gandi', 'Mahatma Gandhi', 'near', {}, 'spelling'); is('Photosyntesis', 'Photosynthesis', 'near', {}, 'spelling'); is('Mississipi', 'Mississippi', 'near'); is('Gandhy', 'Gandhi', 'near'); is('Gnadhi', 'Gandhi', 'near');
is('Slovakia', 'Slovenia', 'wrong'); is('Austria', 'Australia', 'wrong', {}, 'close-spelling'); is('Iraq', 'Iran', 'wrong'); is('Oman', 'Omen', 'wrong'); is('Niger', 'Nigeria', 'wrong'); is('Sydney', 'Canberra', 'wrong');
is('Mahatma Gandi', 'Mahatma Gandhi', 'partial', { fuzzy: false });
// case, punctuation, articles, accents, order
is('NEW DELHI!', 'new delhi', 'exact'); is('the nile', 'Nile', 'exact'); is('  Nile  ', 'The Nile.', 'exact'); is('Café', 'cafe', 'exact'); is("Don't", 'dont', 'exact');
is('Delhi, New', 'New Delhi', 'near', {}, 'word-order');
// extra words and partial answers
is('It is 7', '7', 'near', {}, 'extra-words'); is('7 cm', '7', 'near'); is('The answer is photosynthesis', 'photosynthesis', 'near');
is('I think it might be around photosynthesis or maybe respiration', 'photosynthesis', 'partial', {}, 'long-answer');
is('Mahatma Gandhi ji', 'Mahatma Gandhi', 'near');
is('Gandhi', 'Mahatma Gandhi', 'partial'); is('Mahatma', 'Mahatma Gandhi', 'partial');
is('World War 1', 'World War 2', 'wrong'); is('Nehru', 'Mahatma Gandhi', 'wrong'); is('banana', 'Mahatma Gandhi', 'wrong');
is('Gandi', 'Mahatma Gandhi', 'partial', {}, 'spelling');
// blank
is('', 'x', 'blank'); is('   ', 'x', 'blank'); is(null, 'x', 'blank'); is(undefined, 'x', 'blank'); is('...', 'x', 'blank');
// alternatives
is('Bombay', 'Mumbai | Bombay', 'exact'); is('mumbay', 'Mumbai; Bombay', 'near'); is('Kolkata', ['Calcutta', 'Kolkata'], 'exact'); is('Madras', 'Chennai / Madras', 'exact'); is('1/2', '1/2', 'exact'); is('AC/DC', 'AC/DC', 'exact');
// other scripts: compared exactly after normalising
is('दिल्ली', 'दिल्ली', 'exact'); is('दिल्ली ', 'दिल्ली.', 'exact'); is('मुंबई', 'दिल्ली', 'wrong');
// the result shape
const r = g('seven', '7'); assert.deepEqual(Object.keys(r).sort(), ['accepted', 'reason', 'reasons', 'review', 'score', 'verdict']);
assert.equal(g('Austria', 'Australia').review, true); assert.equal(g('banana', 'Australia').review, false);
assert.equal(g('Gandhi', 'Mahatma Gandhi').score, 0.5); assert.equal(g('Gandhi', 'Mahatma Gandhi').review, true);
// marks
assert.equal(suggestMarks(g('seven', '7'), 10), 10); assert.equal(suggestMarks(g('Gandhi', 'Mahatma Gandhi'), 10), 5); assert.equal(suggestMarks(g('Gandhi', 'Mahatma Gandhi'), 5), 2.5);
assert.equal(suggestMarks(g('Nehru', 'Mahatma Gandhi'), 10), 0); assert.equal(suggestMarks(g('', 'x'), 10), 0); assert.equal(suggestMarks(g('x', 'x'), 0), 0);
assert.equal(suggestMarks({ accepted: false, score: 0.66 }, 3), 2); // 1.98 -> nearest half = 2
// speed: a 100-character answer against many alternatives stays quick
const t = Date.now(); for (let i = 0; i < 2000; i += 1) g('Mahatma Gandi was the father of the nation of india, i think', 'Mahatma Gandhi | M K Gandhi | Gandhiji'); assert.ok(Date.now() - t < 3000, 'too slow ' + (Date.now() - t));
assert.equal(normalise('  1,00,000 '), '100000');
console.log(`grading ok (${n} cases) from ${target.split('/').slice(-3).join('/')}`);

// strict: smart matching switched off
const st = (a, b) => g(a, b, { strict: true }).accepted;
assert.equal(st('Mars', 'mars'), true);                 // case still ignored
assert.equal(st('The Nile!', 'nile'), true);            // punctuation and a leading article still ignored
assert.equal(st('Mumbai', 'Mumbai | Bombay'), true);    // listed alternatives still count
assert.equal(st('seven', '7'), false);                  // no number words
assert.equal(st('Mahatma Gandi', 'Mahatma Gandhi'), false); // no spelling slips
assert.equal(st('Delhi New', 'New Delhi'), false);      // no word order
assert.equal(st('It is 7', '7'), false);                // no extra words
assert.equal(g('seven', '7').accepted, true);           // default is unchanged
console.log('strict ok');
