import { contest } from '../content/contest.js';

const copy = contest.questions;
const { time, limits } = copy;
const MAX_ROWS = 500;

// Column names in the template, and other spellings that are accepted.
const COLUMNS = [
  { key: 'questionText', title: 'Question', names: ['question', 'questiontext'], required: true },
  { key: 'questionType', title: 'Type', names: ['type', 'questiontype'] },
  { key: 'difficulty', title: 'Difficulty', names: ['difficulty'] },
  { key: 'category', title: 'Category', names: ['category'] },
  ...copy.optionKeys.map((key) => ({ key: `option${key}`, title: `Option ${key}`, names: [`option${key.toLowerCase()}`] })),
  { key: 'correctAnswer', title: 'Correct answer', names: ['correctanswer', 'answer', 'correct'], required: true },
  { key: 'defaultTimeSeconds', title: 'Time (seconds)', names: ['timeseconds', 'time', 'defaulttimeseconds', 'defaulttime'] },
  { key: 'idealTimeSeconds', title: 'Ideal time (seconds)', names: ['idealtimeseconds', 'idealtime'] },
];

const norm = (value) => String(value ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const clean = (value) => (value === null || value === undefined ? '' : String(value).trim());
const toWhole = (value) => (/^\d+$/.test(clean(value)) ? Number(clean(value)) : NaN);

// Finds a type or difficulty from its key or its label, in any letter case.
function findKey(list, value, fallback) {
  const text = norm(value);
  if (!text) return fallback;
  return list.find((item) => norm(item.key) === text || norm(item.label) === text)?.key;
}

// Turns the sheet (rows of cells, first row = names) into rows ready to check and send.
// Returns { rows, missing } where `missing` lists required columns not found.
export function parseQuestionSheet(sheet) {
  if (!Array.isArray(sheet) || sheet.length < 2) return { rows: [], missing: [] };

  const header = sheet[0].map(norm);
  const index = {};
  COLUMNS.forEach((column) => {
    index[column.key] = header.findIndex((name) => column.names.includes(name));
  });

  const missing = COLUMNS.filter((column) => column.required && index[column.key] < 0).map((column) => column.title);
  if (missing.length) return { rows: [], missing };

  const rows = [];
  sheet.slice(1, MAX_ROWS + 1).forEach((cells, offset) => {
    const get = (key) => (index[key] >= 0 ? clean(cells[index[key]]) : '');
    if (!cells.some((cell) => clean(cell))) return; // blank row

    const errors = [];
    const questionType = findKey(copy.types, get('questionType'), copy.types[0].key);
    const difficulty = findKey(copy.difficulties, get('difficulty'), copy.difficulties[0].key);
    const questionText = get('questionText');
    const isMcq = questionType === 'mcq';

    if (questionText.length < limits.textMin) errors.push(copy.errors.text(limits.textMin));
    if (questionText.length > limits.textMax) errors.push(`Question is longer than ${limits.textMax} characters.`);
    if (!questionType) errors.push(`Type must be one of: ${copy.types.map((item) => item.label).join(', ')}.`);
    if (!difficulty) errors.push(`Difficulty must be one of: ${copy.difficulties.map((item) => item.label).join(', ')}.`);
    if (get('category').length > limits.categoryMax) errors.push(`Category is longer than ${limits.categoryMax} characters.`);

    let options = null;
    let correctAnswer = get('correctAnswer');
    if (isMcq) {
      options = Object.fromEntries(copy.optionKeys.map((key) => [key, get(`option${key}`)]));
      const empty = copy.optionKeys.filter((key) => !options[key]);
      if (empty.length) errors.push(`Fill in option ${empty.join(', ')}.`);
      const letter = correctAnswer.toUpperCase();
      if (copy.optionKeys.includes(letter)) {
        correctAnswer = letter;
      } else {
        // The correct answer may also be written out as the option's text.
        const match = copy.optionKeys.find((key) => options[key] && options[key].toLowerCase() === correctAnswer.toLowerCase());
        if (match) correctAnswer = match;
        else errors.push(`Correct answer must be ${copy.optionKeys.join(', ')} or match one option.`);
      }
    } else if (!correctAnswer) {
      errors.push(copy.errors.correctText);
    }

    const rawTime = get('defaultTimeSeconds');
    const seconds = rawTime ? toWhole(rawTime) : time.default;
    if (Number.isNaN(seconds) || seconds < time.min || seconds > time.max) errors.push(`Time must be a whole number from ${time.min} to ${time.max}.`);

    const rawIdeal = get('idealTimeSeconds');
    const ideal = rawIdeal ? toWhole(rawIdeal) : null;
    if (rawIdeal && (Number.isNaN(ideal) || ideal < 1 || ideal > limits.idealMax)) errors.push(`Ideal time must be a whole number from 1 to ${limits.idealMax}.`);

    rows.push({
      row: offset + 2, // the row number as Excel shows it
      title: questionText,
      errors,
      body: errors.length
        ? null
        : {
            questionText,
            questionType,
            difficulty,
            category: get('category') || null,
            options,
            correctAnswer,
            defaultTimeSeconds: seconds,
            idealTimeSeconds: ideal,
          },
    });
  });

  return { rows, missing: [] };
}

// Reads the first sheet of an .xlsx file.
export async function readQuestionFile(file) {
  const { default: readExcelFile } = await import('read-excel-file/browser');
  const sheets = await readExcelFile(file);
  return sheets?.[0]?.data || [];
}

// Saves a template file with the column names and two example rows.
export async function downloadTemplate() {
  const { default: writeExcelFile } = await import('write-excel-file/browser');
  const header = COLUMNS.map((column) => ({ value: column.title, fontWeight: 'bold' }));
  const data = [
    header,
    ['What is 2 + 2?', 'Multiple choice', 'Easy', 'Maths', '3', '4', '5', '6', 'B', time.default, null],
    ['Name the capital of India', 'Written answer', 'Easy', 'General knowledge', null, null, null, null, 'New Delhi', time.default, null],
  ];
  await writeExcelFile(data).toFile(copy.import.templateFile);
}
