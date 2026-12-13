/**
 * validate({ params, query, body }) parses each part with a zod schema and
 * replaces it with the parsed (coerced, defaulted, trimmed) value.
 */
const validate = (schemas) => (req, _res, next) => {
  try {
    for (const key of ['params', 'query', 'body']) {
      if (schemas[key]) req[key] = schemas[key].parse(req[key] ?? {});
    }
    next();
  } catch (err) {
    next(err);
  }
};

module.exports = { validate };
