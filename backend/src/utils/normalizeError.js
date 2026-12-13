const { ZodError } = require('zod');
const { AppError } = require('./AppError');

/** Turns any thrown value into { status, code, message, details } (shared by REST and Socket.io). */
function normalizeError(err) {
  if (err instanceof AppError) {
    return { status: err.status, code: err.code, message: err.message, details: err.details };
  }
  if (err instanceof ZodError) {
    return {
      status: 400,
      code: 'VALIDATION',
      message: err.issues[0] ? `${err.issues[0].path.join('.') || 'input'}: ${err.issues[0].message}` : 'Invalid input',
      details: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    };
  }
  if (err?.type === 'entity.parse.failed') return { status: 400, code: 'BAD_JSON', message: 'Malformed JSON body' };
  if (err?.type === 'entity.too.large') return { status: 413, code: 'TOO_LARGE', message: 'Request body too large' };
  if (err?.name === 'TokenExpiredError') return { status: 401, code: 'TOKEN_EXPIRED', message: 'Token expired' };
  if (err?.name === 'JsonWebTokenError') return { status: 401, code: 'INVALID_TOKEN', message: 'Invalid token' };

  // PostgreSQL errors
  if (err?.code === '23505') return { status: 409, code: 'CONFLICT', message: 'That record already exists' };
  if (err?.code === '23503') {
    return { status: 409, code: 'IN_USE', message: 'This record is referenced by other data and cannot be changed' };
  }
  if (err?.code === '23514') {
    if (/quota/i.test(err.message)) return { status: 403, code: 'QUOTA', message: 'Question quota reached' };
    return { status: 400, code: 'CONSTRAINT', message: 'Data violates a database rule' };
  }
  return { status: 500, code: 'INTERNAL', message: 'Something went wrong' };
}

module.exports = { normalizeError };
