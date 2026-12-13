'use strict';

const { env } = require('../config/env');
const { AppError } = require('../utils/AppError');
const { gradeAnswer } = require('../utils/grading');

/** Cleans what a player sent. MCQ -> 'A'..'D'. Subjective -> trimmed text, length-limited. */
function normalizeAnswer(type, raw) {
  if (typeof raw !== 'string' && typeof raw !== 'number') {
    throw new AppError(400, 'Invalid answer', 'VALIDATION');
  }
  const value = String(raw).trim();
  if (!value) throw new AppError(400, 'Answer cannot be empty', 'VALIDATION');

  if (type === 'mcq') {
    const letter = value.toUpperCase();
    if (!['A', 'B', 'C', 'D'].includes(letter)) throw new AppError(400, 'Choose option A, B, C or D', 'VALIDATION');
    return letter;
  }
  if (value.length > env.ANSWER_MAX_LENGTH) {
    throw new AppError(400, `Answer is too long (max ${env.ANSWER_MAX_LENGTH} characters)`, 'VALIDATION');
  }
  return value;
}

/**
 * MCQ: exact letter. Subjective: the grader (utils/grading.js) decides - alternatives, numbers and number words,
 * word order and (unless SUBJECTIVE_FUZZY=false) small spelling mistakes are accepted.
 */
function judge(question, value) {
  if (question.type === 'mcq') return value === question.correct;
  return gradeAnswer(value, question.correct, {
    numericTolerance: env.SUBJECTIVE_NUMERIC_TOLERANCE,
    fuzzy: env.SUBJECTIVE_FUZZY,
  }).accepted;
}

/** Faster answers earn up to SPEED_BONUS_MAX extra points, shrinking linearly to 0 at the time limit. */
function speedBonus(timeMs, limitMs) {
  if (!limitMs) return 0;
  return Math.round(env.SPEED_BONUS_MAX * Math.max(0, 1 - timeMs / limitMs));
}

function pointsFor(correct, timeMs, limitMs) {
  return correct ? env.POINTS_PER_CORRECT + speedBonus(timeMs, limitMs) : 0 - env.WRONG_ANSWER_PENALTY;
}

module.exports = { normalizeAnswer, judge, speedBonus, pointsFor };
