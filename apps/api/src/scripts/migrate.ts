import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool, withTransaction } from '../db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const migrationsDir = path.resolve(__dirname, '../../../../database/migrations');

async function runMigrations() {
  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version VARCHAR(64) PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  for (const file of files) {
    const existing = await pool.query(`SELECT version FROM schema_migrations WHERE version = $1`, [file]);
    if (existing.rows.length > 0) {
      console.log(`[migrate] already applied: ${file}`);
      continue;
    }

    const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
    await withTransaction(async (client) => {
      await client.query(sql);
      await client.query(`INSERT INTO schema_migrations (version) VALUES ($1) ON CONFLICT DO NOTHING`, [file]);
    });
    console.log(`[migrate] applied: ${file}`);
  }
}

runMigrations()
  .then(async () => {
    await pool.end();
    console.log('[migrate] done');
  })
  .catch(async (err) => {
    console.error('[migrate] failed:', err);
    await pool.end();
    process.exit(1);
  });
