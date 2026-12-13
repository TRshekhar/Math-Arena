# Written-answer grading for the backend

`utils/grading.js` is a CommonJS module with no dependencies. `node grading.test.js` runs 70 checks against it. It is the same logic the frontend uses for the "Written answers" review on the History page, so the suggestions you see there match what the server would accept.

## What it accepts

| Given | Expected | Result |
|---|---|---|
| `seven`, `Seven.` | `7` | accepted (number written as words) |
| `twenty-one`, `1,00,000` | `21`, `one lakh` | accepted |
| `Mahatma Gandi` | `Mahatma Gandhi` | accepted (one spelling slip) |
| `Delhi, New` | `New Delhi` | accepted (word order) |
| `It is 7` | `7` | accepted (a few extra words) |
| `Gandhi` | `Mahatma Gandhi` | not accepted: partial, 50% (review only) |
| `8` | `7`, or `Iraq` for `Iran`, or `Austria` for `Australia` | not accepted |

Short words get no spelling slack (4 letters or fewer), medium words one slip, long words two. Two wrong letters in the same word are never accepted below 15 letters, so `Slovakia` does not pass for `Slovenia`. English spelling only: other scripts are compared exactly after ignoring case, punctuation and spacing.

## Install: replace one file

Your `scoring.js` already calls `gradeAnswer(value, question.correct, { numericTolerance, fuzzy })` and uses only `.accepted`, so nothing else changes.

1. Replace `backend/src/utils/grading.js` with `utils/grading.js` from this zip.
2. Restart the server. `SUBJECTIVE_NUMERIC_TOLERANCE` and `SUBJECTIVE_FUZZY` in `env.js` keep working.

The return value is `{ verdict, score, accepted, reason, reasons, review }`. `reason` is `'match'` or `'no_match'`, the same as the stand-in it replaces. Count only `accepted` as correct. `partial` (a score between 0 and 1) is for people to look at: scoring stays right or wrong, with the same points.

## Why replace the stand-in

I ran 37 answers through both. The stand-in you have now gets these wrong, and this file gets them right:

- **Wrongly accepted:** `Austria` for `Australia`.
- **Wrongly rejected:** `two lakh fifty thousand` for `250000`, `1,00,000` for `one lakh`, `2 million` for `two million`, `two point five` for `2.5`, `minus five` for `-5`, `Gnadhi` for `Gandhi`, `the nile` for `Nile`, `It is 7` for `7`, `The answer is photosynthesis` for `photosynthesis`, `Mahatma Gandhi ji` for `Mahatma Gandhi`, and `mumbay` for `Mumbai; Bombay`.

## Per-contest switch: Smart answer matching on or off

The contest setup now has a **Smart answer matching** switch (on by default). Off means only the same words count: case, accents, punctuation, spacing and a leading a/an/the are still ignored, and alternatives in the model answer (`Mumbai | Bombay`) still work, but number words, spelling slips and word order are not accepted. In the grader this is `gradeAnswer(given, expected, { strict: true })`.

The frontend sends `settings.smartGrading: false` in `POST /api/contests` only when the switch is off. Turning it on sends nothing new. To make the server honour it:

1. Accept `smartGrading` (boolean) in `settings` for create, `PATCH` and `admin:updateSettings`, and store it with the contest settings. Your settings validator rejects unknown keys today, so until you add it, creating a contest with the switch off falls back: the frontend retries without the key, creates the contest, and tells the organiser live answers will still use smart matching.
2. In `scoring.js`, pass the contest's setting to the judge. Your file already has `judge(question, value)`; change it and its callers:

```js
function judge(question, value, settings = {}) {
  if (question.type === 'mcq') return value === question.correct;
  return gradeAnswer(value, question.correct, {
    numericTolerance: env.SUBJECTIVE_NUMERIC_TOLERANCE,
    fuzzy: env.SUBJECTIVE_FUZZY,
    strict: settings.smartGrading === false,
  }).accepted;
}
```

Callers (live `answer:submit`, test scoring, the single-screen answers route) pass `contest.settings`. I have not seen those callers, so I could not edit them.

The History page already reads `contest.settings.smartGrading` from `GET /api/history/:id` once you store it. Until then, it uses what this browser remembered when the contest was created.

## Things to know before you switch it on

- **Behaviour changes in live contests.** Answers such as `seven` for `7` start counting as right while the contest runs. Contests already finished keep their stored results.
- **Alternatives in `correctAnswer`.** A string with `|` or `;` between parts, or ` / ` with spaces around it, is now read as several accepted answers (`Mumbai | Bombay`). Check that no existing question uses those characters inside one answer. `AC/DC` and `1/2` are not split.
- **Keep the two copies in step.** `utils/grading.js` here is generated from the frontend's `src/utils/grading.js`. If you change one, change the other and run the tests again.
- Alternatives are also split on `;` and `|` without spaces (`Mumbai;Bombay`). The stand-in needed spaces around them.
