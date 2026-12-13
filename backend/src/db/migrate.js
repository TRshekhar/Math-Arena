// Usage: npm run migrate
// 1. Applies schema.sql if the base tables do not exist yet.
// 2. Applies every file in src/db/migrations/*.sql once (tracked in schema_migrations).
const fs = require('node:fs');
const path = require('node:path');
const { pool } = require('./pool');

const here = __dirname;
// Database files live in <repo>/database (shared with the seeds), outside backend/.
const dbDir = path.resolve(here, '../../../database');

async function main() {
  const client = await pool.connect();
  try {
    const { rows } = await client.query("SELECT to_regclass('public.users') AS t");
    if (!rows[0].t) {
      console.log('Base schema not found, applying schema.sql ...');
      await client.query(fs.readFileSync(path.join(dbDir, 'schema.sql'), 'utf8'));
    }

    await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      name TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())`);

    const dir = path.join(dbDir, 'migrations');
    const files = fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
    const done = new Set((await client.query('SELECT name FROM schema_migrations')).rows.map((r) => r.name));

    for (const file of files) {
      if (done.has(file)) continue;
      console.log(`Applying ${file} ...`);
      try {
        await client.query('BEGIN');
        await client.query(fs.readFileSync(path.join(dir, file), 'utf8'));
        await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file]);
        await client.query('COMMIT');
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      }
    }
    console.log('Database is up to date.');
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((err) => {
  console.error('Migration failed:', err.message);
  process.exit(1);
});
