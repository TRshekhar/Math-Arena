const { z } = require('zod');
const { env } = require('../../config/env');
const { query, withTransaction } = require('../../db/pool');
const images = require('../images/images.service');
const { AppError } = require('../../utils/AppError');

// ---- validation -------------------------------------------------------------
const typeEnum = z.preprocess((v) => (v === 'objective' ? 'mcq' : v), z.enum(['mcq', 'subjective']));
const optionText = z.string().trim().min(1).max(500);
// A picture uploaded earlier (POST /api/questions/images). Extra keys (url, width...) are ignored, so a client
// can send back what it received. Leave the field out = unchanged, null = remove.
const imageRef = z.object({
  imageId: z.coerce.number().int().positive(),
  alt: z.string().trim().max(env.IMAGE_ALT_MAX_LENGTH).nullish(),
});

const shape = {
  questionText: z.string().trim().min(3).max(2000),
  questionType: typeEnum.default('mcq'),
  difficulty: z.enum(['easy', 'medium', 'hard']).default('easy'),
  category: z.string().trim().max(60).nullish(),
  options: z.object({ A: optionText, B: optionText, C: optionText, D: optionText }).nullish(),
  image: imageRef.nullish(),
  optionImages: z.object({ A: imageRef.nullish(), B: imageRef.nullish(), C: imageRef.nullish(), D: imageRef.nullish() }).nullish(),
  correctAnswer: z.string().trim().min(1).max(env.ANSWER_MAX_LENGTH),
  defaultTimeSeconds: z
    .number()
    .int()
    .min(env.QUESTION_TIME_MIN_SECONDS)
    .max(env.QUESTION_TIME_MAX_SECONDS)
    .default(Math.min(Math.max(25, env.QUESTION_TIME_MIN_SECONDS), env.QUESTION_TIME_MAX_SECONDS)),
  idealTimeSeconds: z.number().int().positive().max(3600).nullish(),
};

const createQuestionSchema = z
  .object(shape)
  .superRefine((q, ctx) => {
    if (q.questionType === 'mcq') {
      if (!q.options) ctx.addIssue({ code: 'custom', path: ['options'], message: 'MCQ needs options A, B, C and D' });
      if (!['A', 'B', 'C', 'D'].includes(q.correctAnswer.toUpperCase())) {
        ctx.addIssue({ code: 'custom', path: ['correctAnswer'], message: 'MCQ correctAnswer must be A, B, C or D' });
      }
    }
  })
  .transform((q) =>
    q.questionType === 'mcq'
      ? { ...q, correctAnswer: q.correctAnswer.toUpperCase() }
      : { ...q, options: null, optionImages: null },
  );

const updateQuestionSchema = z.object(shape).partial().strict();

const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  type: typeEnum.optional(),
  difficulty: z.enum(['easy', 'medium', 'hard']).optional(),
  category: z.string().trim().max(60).optional(),
  q: z.string().trim().max(100).optional(),
  sort: z.enum(['newest', 'oldest']).default('newest'),
});

// ---- mapping ----------------------------------------------------------------
const toApi = (r, imgs = {}) => ({
  id: r.question_id,
  questionText: r.question_text,
  questionType: r.question_type,
  difficulty: r.difficulty,
  category: r.category,
  options: r.question_type === 'mcq' ? { A: r.option_a, B: r.option_b, C: r.option_c, D: r.option_d } : null,
  image: imgs.Q ?? null,
  optionImages: r.question_type === 'mcq'
    ? { A: imgs.A ?? null, B: imgs.B ?? null, C: imgs.C ?? null, D: imgs.D ?? null }
    : null,
  correctAnswer: r.correct_answer,
  defaultTimeSeconds: r.default_time_seconds,
  idealTimeSeconds: r.ideal_time_seconds,
  idealTimeSource: r.ideal_time_source,
  createdAt: r.created_at,
  deletedAt: r.deleted_at,
});

const toInput = (a) => ({
  questionText: a.questionText,
  questionType: a.questionType,
  difficulty: a.difficulty,
  category: a.category,
  options: a.options,
  image: a.image ? { imageId: a.image.imageId, alt: a.image.alt } : null,
  optionImages: a.optionImages
    ? Object.fromEntries(['A', 'B', 'C', 'D'].map((k) => [k, a.optionImages[k] ? { imageId: a.optionImages[k].imageId, alt: a.optionImages[k].alt } : null]))
    : null,
  correctAnswer: a.correctAnswer,
  defaultTimeSeconds: a.defaultTimeSeconds,
  idealTimeSeconds: a.idealTimeSource === 'manual' ? a.idealTimeSeconds : null,
});

// ---- queries ----------------------------------------------------------------
async function list(userId, f, deleted) {
  const where = ['user_id = $1', deleted ? 'deleted_at IS NOT NULL' : 'deleted_at IS NULL'];
  const params = [userId];
  const add = (sql, value) => {
    params.push(value);
    where.push(sql.replace('?', `$${params.length}`));
  };
  if (f.type) add('question_type = ?', f.type);
  if (f.difficulty) add('difficulty = ?', f.difficulty);
  if (f.category) add('category = ?', f.category);
  if (f.q) add("question_text ILIKE '%' || ? || '%'", f.q);

  const order = deleted ? 'deleted_at' : 'created_at';
  params.push(f.limit, (f.page - 1) * f.limit);
  const { rows } = await query(
    `SELECT *, count(*) OVER() AS total FROM questions
      WHERE ${where.join(' AND ')}
      ORDER BY ${order} ${f.sort === 'oldest' ? 'ASC' : 'DESC'}, question_id DESC
      LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );
  const total = rows[0]?.total ?? 0;
  const imgs = await images.loadForQuestions(rows.map((r) => r.question_id));
  return { items: rows.map((r) => toApi(r, imgs.get(r.question_id))), page: f.page, limit: f.limit, total, pages: Math.ceil(total / f.limit) };
}

const listActive = (userId, filters) => list(userId, filters, false);
/** Soft-deleted questions of the logged-in user, filterable by type/difficulty/category. */
const listDeleted = (userId, filters) => list(userId, filters, true);

async function getRow(userId, id, db = { query }) {
  const { rows } = await db.query('SELECT * FROM questions WHERE question_id = $1 AND user_id = $2', [id, userId]);
  if (!rows[0]) throw new AppError(404, 'Question not found', 'NOT_FOUND');
  return rows[0];
}

async function getQuestion(userId, id, db) {
  const row = await getRow(userId, id, db);
  const imgs = await images.loadForQuestions([row.question_id], db);
  return toApi(row, imgs.get(row.question_id));
}

const INSERT_COLS = `user_id, question_text, question_type, difficulty, category,
  option_a, option_b, option_c, option_d, correct_answer, default_time_seconds, ideal_time_seconds, ideal_time_source`;

/**
 * Upload a question. If the user deleted this very question earlier (same type, text, options and correct
 * answer, ignoring case and extra spaces), the old row is brought back instead of storing a duplicate: it keeps
 * its id, and the user's current category, difficulty, time and wording are applied to it. Pictures are not part
 * of that match; a picture sent with the question replaces the old one, otherwise the old one is kept.
 * Otherwise a new row with a new id is stored. Either way one quota slot is used.
 */
async function createQuestion(userId, q) {
  const o = q.options ?? {};
  return withTransaction(async (db) => {
    const { rows: found } = await db.query(
      `SELECT question_id FROM questions
        WHERE user_id = $1 AND deleted_at IS NOT NULL
          AND content_hash = question_content_hash($2, $3, $4, $5, $6, $7, $8)
        ORDER BY deleted_at DESC LIMIT 1`,
      [userId, q.questionType, q.questionText, o.A ?? null, o.B ?? null, o.C ?? null, o.D ?? null, q.correctAnswer],
    );
    if (found[0]) {
      const id = found[0].question_id;
      await db.query('SELECT restore_question($1, $2)', [id, userId]); // takes a quota slot; fails with QUOTA when full
      const { rows } = await db.query(
        `UPDATE questions SET question_text=$3, question_type=$4, difficulty=$5, category=$6,
                option_a=$7, option_b=$8, option_c=$9, option_d=$10, correct_answer=$11,
                default_time_seconds=$12,
                ideal_time_seconds = COALESCE($13, ideal_time_seconds),
                ideal_time_source = CASE WHEN $13::int IS NULL THEN ideal_time_source ELSE 'manual' END
          WHERE question_id=$1 AND user_id=$2 RETURNING *`,
        [id, userId, q.questionText, q.questionType, q.difficulty, q.category ?? null,
          o.A ?? null, o.B ?? null, o.C ?? null, o.D ?? null, q.correctAnswer, q.defaultTimeSeconds,
          q.idealTimeSeconds ?? null],
      );
      await images.setQuestionImages(db, userId, id, q);
      await syncScheduledContests(db, rows[0]);
      return { ...(await getQuestion(userId, id, db)), restoredFromDeleted: true };
    }
    // ideal_time_seconds NULL -> the database trigger fills an estimate and marks it 'estimated'
    const { rows } = await db.query(
      `INSERT INTO questions (${INSERT_COLS})
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12, CASE WHEN $12::int IS NULL THEN 'estimated' ELSE 'manual' END)
       RETURNING *`,
      [userId, q.questionText, q.questionType, q.difficulty, q.category ?? null, o.A ?? null, o.B ?? null,
        o.C ?? null, o.D ?? null, q.correctAnswer, q.defaultTimeSeconds, q.idealTimeSeconds ?? null],
    );
    await images.setQuestionImages(db, userId, rows[0].question_id, q);
    return getQuestion(userId, rows[0].question_id, db);
  });
}

/**
 * A contest keeps its own copy of each question. While a contest has not been opened yet (still "scheduled")
 * the copy follows edits, so the organizer sees and runs the latest wording and pictures. Once it is opened,
 * started or finished the copy is frozen: history always shows the question as it was asked.
 */
async function syncScheduledContests(db, q) {
  const { manager } = require('../../sockets/contestManager'); // loaded here to avoid a circular require
  const openIds = [...manager.byId.keys()];
  const { rows } = await db.query(
    `UPDATE history_questions hq
        SET question_text = $2, question_type = $3, difficulty = $4, category = $5,
            option_a = $6, option_b = $7, option_c = $8, option_d = $9, correct_answer = $10
       FROM history h
      WHERE hq.question_id = $1 AND h.contest_id = hq.contest_id
        AND h.status = 'scheduled' AND h.contest_id <> ALL($11::bigint[])
      RETURNING hq.contest_id`,
    [q.question_id, q.question_text, q.question_type, q.difficulty, q.category,
      q.option_a, q.option_b, q.option_c, q.option_d, q.correct_answer, openIds],
  );
  await images.resnapshot(db, q.question_id, rows.map((r) => r.contest_id));
}

async function updateQuestion(userId, id, patch) {
  const current = await getQuestion(userId, id);
  if (current.deletedAt) throw new AppError(409, 'Restore the question before editing it', 'DELETED');

  // Merge, then validate the whole question again so the result is always consistent.
  const merged = createQuestionSchema.parse({ ...toInput(current), ...patch });
  const o = merged.options ?? {};
  return withTransaction(async (db) => {
    const { rows } = await db.query(
      `UPDATE questions SET question_text=$3, question_type=$4, difficulty=$5, category=$6,
              option_a=$7, option_b=$8, option_c=$9, option_d=$10, correct_answer=$11,
              default_time_seconds=$12,
              ideal_time_seconds = COALESCE($13, ideal_time_seconds),
              ideal_time_source = CASE WHEN $13::int IS NULL THEN ideal_time_source ELSE 'manual' END
        WHERE question_id=$1 AND user_id=$2 RETURNING *`,
      [id, userId, merged.questionText, merged.questionType, merged.difficulty, merged.category ?? null,
        o.A ?? null, o.B ?? null, o.C ?? null, o.D ?? null, merged.correctAnswer, merged.defaultTimeSeconds,
        patch.idealTimeSeconds ?? null],
    );
    await images.setQuestionImages(db, userId, id, merged);
    await syncScheduledContests(db, rows[0]);
    return getQuestion(userId, id, db);
  });
}

async function softDelete(userId, id) {
  const { rows } = await query('SELECT soft_delete_question($1, $2) AS done', [id, userId]);
  if (!rows[0].done) throw new AppError(404, 'Question not found or already deleted', 'NOT_FOUND');
}

async function restore(userId, id) {
  try {
    const { rows } = await query('SELECT restore_question($1, $2) AS done', [id, userId]);
    if (!rows[0].done) throw new AppError(404, 'Deleted question not found', 'NOT_FOUND');
  } catch (err) {
    if (err.code === '23514') throw new AppError(409, 'Cannot restore: question quota reached', 'QUOTA');
    throw err;
  }
  return getQuestion(userId, id);
}

/** Permanent delete, allowed only for questions that are already soft-deleted. */
async function hardDelete(userId, id) {
  try {
    const { rowCount } = await query(
      'DELETE FROM questions WHERE question_id = $1 AND user_id = $2 AND deleted_at IS NOT NULL',
      [id, userId],
    );
    if (!rowCount) throw new AppError(404, 'Soft-deleted question not found', 'NOT_FOUND');
  } catch (err) {
    if (err.code === '23503') {
      throw new AppError(409, 'This question was used in a contest and is kept for its history', 'IN_USE');
    }
    throw err;
  }
}

module.exports = { createQuestionSchema, updateQuestionSchema, listQuerySchema, listActive, listDeleted, getQuestion, createQuestion, updateQuestion, softDelete, restore, hardDelete };
