const crypto = require('node:crypto');
const sharp = require('sharp');
const { env } = require('../../config/env');
const { query, withTransaction } = require('../../db/pool');
const { AppError } = require('../../utils/AppError');
const storage = require('./storage');

const SLOTS = ['Q', 'A', 'B', 'C', 'D']; // Q = the question, A-D = MCQ options
const mb = (n) => `${Math.round((n / 1048576) * 10) / 10} MB`;

// ---- shape returned to clients ------------------------------------------------
const present = (r, alt) => ({
  imageId: r.image_id,
  url: storage.get().url(r.storage_key),
  alt: alt ?? null,
  width: r.width,
  height: r.height,
});

// ---- processing -----------------------------------------------------------------
/**
 * Accepts JPEG, PNG or WebP only (SVG and everything else is refused). The file must really decode as a
 * picture, it is turned the right way up, resized to QUESTION_IMAGE_MAX_DIMENSION, stripped of metadata
 * (camera, GPS) and saved as WebP.
 */
async function processImage(buffer) {
  const opts = { limitInputPixels: env.QUESTION_IMAGE_MAX_PIXELS };
  let format;
  try {
    format = (await sharp(buffer, opts).metadata()).format;
  } catch {
    throw new AppError(400, 'That file is not a valid image (or it is too large in pixels)', 'BAD_IMAGE');
  }
  if (!['jpeg', 'png', 'webp'].includes(format)) {
    throw new AppError(415, 'Only JPEG, PNG or WebP images are allowed', 'UNSUPPORTED_IMAGE');
  }
  try {
    const { data, info } = await sharp(buffer, opts)
      .rotate() // applies the camera orientation before the metadata is dropped
      .resize({ width: env.QUESTION_IMAGE_MAX_DIMENSION, height: env.QUESTION_IMAGE_MAX_DIMENSION, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: env.QUESTION_IMAGE_WEBP_QUALITY })
      .toBuffer({ resolveWithObject: true });
    return { data, width: info.width, height: info.height };
  } catch {
    throw new AppError(400, 'That image could not be read', 'BAD_IMAGE');
  }
}

// ---- upload / usage / delete ------------------------------------------------------
/** Stores one uploaded picture for the user. The same picture uploaded again is stored only once. */
async function uploadImage(userId, file) {
  if (!file?.buffer?.length) throw new AppError(400, 'Send the picture in the "image" field', 'NO_FILE');
  const { data, width, height } = await processImage(file.buffer);
  const sha256 = crypto.createHash('sha256').update(data).digest('hex');

  return withTransaction(async (db) => {
    // One upload at a time per user, so two parallel uploads cannot both slip under the quota.
    await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`images:${userId}`]);

    const same = await db.query(
      'UPDATE images SET created_at = now() WHERE user_id = $1 AND sha256 = $2 RETURNING *', // restarts the unused-upload timer
      [userId, sha256],
    );
    if (same.rows[0]) return present(same.rows[0]);

    const used = Number((await db.query('SELECT COALESCE(sum(bytes), 0) AS n FROM images WHERE user_id = $1', [userId])).rows[0].n);
    if (used + data.length > env.IMAGE_QUOTA_BYTES_PER_USER) {
      throw new AppError(403, `Image storage is full (${mb(env.IMAGE_QUOTA_BYTES_PER_USER)} per user). Delete images you no longer use.`, 'IMAGE_QUOTA', {
        usedBytes: used, quotaBytes: env.IMAGE_QUOTA_BYTES_PER_USER,
      });
    }

    const key = `q/${userId}/${crypto.randomBytes(16).toString('hex')}.webp`;
    await storage.get().put(key, data, 'image/webp');
    try {
      const { rows } = await db.query(
        `INSERT INTO images (user_id, storage_key, mime, bytes, width, height, sha256)
         VALUES ($1, $2, 'image/webp', $3, $4, $5, $6) RETURNING *`,
        [userId, key, data.length, width, height, sha256],
      );
      return present(rows[0]);
    } catch (err) {
      await storage.get().remove(key).catch(() => {});
      throw err;
    }
  });
}

async function usage(userId) {
  const { rows } = await query('SELECT count(*) AS n, COALESCE(sum(bytes), 0) AS used FROM images WHERE user_id = $1', [userId]);
  return {
    count: Number(rows[0].n),
    usedBytes: Number(rows[0].used),
    quotaBytes: env.IMAGE_QUOTA_BYTES_PER_USER,
    maxFileBytes: env.QUESTION_IMAGE_MAX_BYTES,
    maxDimension: env.QUESTION_IMAGE_MAX_DIMENSION,
  };
}

/** Frees storage: only an image that no question and no contest history uses can be deleted. */
async function deleteImage(userId, imageId) {
  const key = await withTransaction(async (db) => {
    const { rows } = await db.query('SELECT storage_key FROM images WHERE image_id = $1 AND user_id = $2 FOR UPDATE', [imageId, userId]);
    if (!rows[0]) throw new AppError(404, 'Image not found', 'NOT_FOUND');
    const used = await db.query(
      `SELECT 1 FROM question_images WHERE image_id = $1
       UNION ALL SELECT 1 FROM history_question_images WHERE image_id = $1 LIMIT 1`,
      [imageId],
    );
    if (used.rowCount) throw new AppError(409, 'This image is used by a question or a contest', 'IN_USE');
    await db.query('DELETE FROM images WHERE image_id = $1', [imageId]);
    return rows[0].storage_key;
  });
  await storage.get().remove(key).catch((err) => console.error('[images] could not remove file:', err.message));
}

// ---- images on questions -------------------------------------------------------------
const bySlot = (rows) => {
  const out = new Map(); // id -> { Q, A, B, C, D }
  for (const r of rows) {
    if (!out.has(r.question_id)) out.set(r.question_id, {});
    out.get(r.question_id)[r.slot] = present(r, r.alt);
  }
  return out;
};

/** Images of the given questions: Map(question_id -> { Q?, A?, B?, C?, D? }). */
async function loadForQuestions(ids, db = { query }) {
  if (!ids.length) return new Map();
  const { rows } = await db.query(
    `SELECT qi.question_id, qi.slot, qi.alt, i.image_id, i.storage_key, i.width, i.height
       FROM question_images qi JOIN images i USING (image_id)
      WHERE qi.question_id = ANY($1::bigint[])`,
    [ids],
  );
  return bySlot(rows);
}

/** The images a contest kept for its questions: Map(question_id -> { Q?, A?, B?, C?, D? }). */
async function loadForHistory(contestId) {
  const { rows } = await query(
    `SELECT h.question_id, h.slot, h.alt, i.image_id, i.storage_key, i.width, i.height
       FROM history_question_images h JOIN images i USING (image_id)
      WHERE h.contest_id = $1`,
    [contestId],
  );
  return bySlot(rows);
}

/**
 * Applies the image part of a question write. For each slot: undefined = leave as is, null = remove,
 * { imageId, alt } = set. `optionImages: null` removes all four option images (used for subjective questions).
 * Every imageId must belong to the user.
 */
async function setQuestionImages(db, userId, questionId, { image, optionImages }) {
  const changes = new Map(); // slot -> null | { imageId, alt }
  if (image !== undefined) changes.set('Q', image);
  if (optionImages === null) for (const s of 'ABCD') changes.set(s, null);
  else if (optionImages) for (const s of 'ABCD') if (optionImages[s] !== undefined) changes.set(s, optionImages[s]);
  if (!changes.size) return;

  const wanted = [...new Set([...changes.values()].filter(Boolean).map((c) => c.imageId))];
  if (wanted.length) {
    const { rows } = await db.query('SELECT image_id FROM images WHERE user_id = $1 AND image_id = ANY($2::bigint[])', [userId, wanted]);
    const have = new Set(rows.map((r) => r.image_id));
    const missing = wanted.filter((id) => !have.has(id));
    if (missing.length) throw new AppError(400, 'Some images do not exist or are not yours', 'BAD_IMAGE', { missing });
  }
  for (const [slot, c] of changes) {
    if (c === null) {
      await db.query('DELETE FROM question_images WHERE question_id = $1 AND slot = $2', [questionId, slot]);
    } else {
      await db.query(
        `INSERT INTO question_images (question_id, slot, image_id, alt) VALUES ($1, $2, $3, $4)
         ON CONFLICT (question_id, slot) DO UPDATE SET image_id = EXCLUDED.image_id, alt = EXCLUDED.alt`,
        [questionId, slot, c.imageId, c.alt || null],
      );
    }
  }
}

/** A new contest keeps its own copy of its questions' images. */
async function snapshot(db, contestId, questionIds) {
  if (!questionIds.length) return;
  await db.query(
    `INSERT INTO history_question_images (contest_id, question_id, slot, image_id, alt)
     SELECT $1, qi.question_id, qi.slot, qi.image_id, qi.alt FROM question_images qi
      WHERE qi.question_id = ANY($2::bigint[])`,
    [contestId, questionIds],
  );
}

/** Contests that are still "scheduled" follow edits of a question, images included. */
async function resnapshot(db, questionId, contestIds) {
  if (!contestIds.length) return;
  await db.query('DELETE FROM history_question_images WHERE question_id = $1 AND contest_id = ANY($2::bigint[])', [questionId, contestIds]);
  await db.query(
    `INSERT INTO history_question_images (contest_id, question_id, slot, image_id, alt)
     SELECT c.id, qi.question_id, qi.slot, qi.image_id, qi.alt
       FROM unnest($2::bigint[]) AS c(id) CROSS JOIN question_images qi WHERE qi.question_id = $1`,
    [questionId, contestIds],
  );
}

// ---- cleanup (maintenance job) -----------------------------------------------------------
/**
 * Deletes pictures that no question and no contest uses and that are older than IMAGE_ORPHAN_GRACE_HOURS
 * (the grace period covers a picture uploaded but not yet saved with a question). Returns how many were removed.
 */
async function sweepOrphans(limit = 200) {
  const { rows } = await query(
    `DELETE FROM images i
      WHERE i.image_id IN (
              SELECT image_id FROM images
               WHERE created_at < now() - make_interval(hours => $1)
                 AND NOT EXISTS (SELECT 1 FROM question_images q WHERE q.image_id = images.image_id)
                 AND NOT EXISTS (SELECT 1 FROM history_question_images h WHERE h.image_id = images.image_id)
               LIMIT $2)
        AND NOT EXISTS (SELECT 1 FROM question_images q WHERE q.image_id = i.image_id)
        AND NOT EXISTS (SELECT 1 FROM history_question_images h WHERE h.image_id = i.image_id)
      RETURNING i.storage_key`,
    [env.IMAGE_ORPHAN_GRACE_HOURS, limit],
  );
  for (const r of rows) {
    await storage.get().remove(r.storage_key).catch((err) => console.error('[images] could not remove file:', err.message));
  }
  return rows.length;
}

module.exports = {
  SLOTS, uploadImage, usage, deleteImage,
  loadForQuestions, loadForHistory, setQuestionImages, snapshot, resnapshot, sweepOrphans,
};
