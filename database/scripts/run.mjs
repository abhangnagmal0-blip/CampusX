// run.mjs - applies SQL files to PostgreSQL.
//   node scripts/run.mjs migrate  -> applies new files from migrations/ in filename order
//   node scripts/run.mjs seed     -> runs every file in seeds/ (they are idempotent)
//   node scripts/run.mjs test     -> runs tests/smoke_test.sql (rolled back, leaves no data)
//   node scripts/run.mjs reset    -> DEV ONLY: wipes the database schema (asks for no confirmation)
//
// How migrations are tracked: a table "schema_migrations" remembers which files ran, together
// with a checksum. A file that already ran is never run again. If you edit an applied file the
// checksum no longer matches and the script stops, because changing history is dangerous.
// To change the schema, add a NEW numbered file instead.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import pg from 'pg';

const here = path.dirname(fileURLToPath(import.meta.url));
const dbDir = path.resolve(here, '..');
dotenv.config({ path: path.resolve(dbDir, '..', '.env') }); // the repo-root .env file

const mode = process.argv[2];
const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL is missing. Copy .env.example to .env first.');
  process.exit(1);
}

const sqlFiles = (folder) =>
  fs.readdirSync(path.join(dbDir, folder)).filter((f) => f.endsWith('.sql')).sort();

const needsSsl = /supabase\.(com|co)/i.test(url) || /sslmode=(require|prefer|verify-ca)/i.test(url);
const client = new pg.Client({
  connectionString: url,
  ...(needsSsl ? { ssl: { rejectUnauthorized: false } } : {}),
});

async function migrate() {
  await client.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename   text PRIMARY KEY,
      checksum   text NOT NULL,
      applied_at timestamptz NOT NULL DEFAULT now()
    )`);
  const applied = new Map(
    (await client.query('SELECT filename, checksum FROM schema_migrations')).rows.map((r) => [r.filename, r.checksum]),
  );

  for (const file of sqlFiles('migrations')) {
    const sql = fs.readFileSync(path.join(dbDir, 'migrations', file), 'utf8');
    const checksum = crypto.createHash('sha256').update(sql).digest('hex');

    if (applied.has(file)) {
      if (applied.get(file) !== checksum) {
        throw new Error(`${file} was already applied but has been edited. Add a new migration instead.`);
      }
      console.log(`skip   ${file}`);
      continue;
    }
    // Each file runs in one transaction: it fully applies or not at all.
    await client.query('BEGIN');
    try {
      await client.query(sql);
      await client.query('INSERT INTO schema_migrations (filename, checksum) VALUES ($1, $2)', [file, checksum]);
      await client.query('COMMIT');
      console.log(`apply  ${file}`);
    } catch (err) {
      await client.query('ROLLBACK');
      throw new Error(`${file} failed: ${err.message}`);
    }
  }
}

async function seed() {
  for (const file of sqlFiles('seeds')) {
    await client.query(fs.readFileSync(path.join(dbDir, 'seeds', file), 'utf8'));
    console.log(`seeded ${file}`);
  }
}

async function test() {
  // Print the PASS lines the test raises as notices.
  client.on('notice', (n) => console.log(n.message));
  await client.query(fs.readFileSync(path.join(dbDir, 'tests', 'smoke_test.sql'), 'utf8'));
  console.log('All database rule tests passed.');
}

async function reset() {
  if (process.env.NODE_ENV === 'production') throw new Error('Refusing to reset a production database.');
  await client.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  console.log('Schema wiped. Run "npm run setup" to rebuild.');
}

try {
  await client.connect();
  if (mode === 'migrate') await migrate();
  else if (mode === 'seed') await seed();
  else if (mode === 'test') await test();
  else if (mode === 'reset') await reset();
  else throw new Error('Usage: node scripts/run.mjs migrate | seed | test | reset');
} catch (err) {
  console.error(err.message);
  process.exitCode = 1;
} finally {
  await client.end();
}
