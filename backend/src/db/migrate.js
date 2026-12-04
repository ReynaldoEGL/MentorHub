import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { pool } from './pool.js';
import { pendingMigrations } from '../utils/migrations.js';

const migrationsPath = resolve(dirname(fileURLToPath(import.meta.url)), '../../migrations');
const client = await pool.connect();
try {
  await client.query('BEGIN');
  // El bloqueo vive en la transacción, también con PgBouncer en modo transaction.
  await client.query('SELECT pg_advisory_xact_lock($1)', [727001]);
  await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
    filename TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`);
  const { rows } = await client.query('SELECT filename FROM schema_migrations');
  const pending = pendingMigrations(await readdir(migrationsPath), rows.map(row => row.filename));
  for (const filename of pending) {
    await client.query(await readFile(resolve(migrationsPath, filename), 'utf8'));
    await client.query('INSERT INTO schema_migrations (filename) VALUES ($1)', [filename]);
  }
  await client.query('COMMIT');
  console.log(pending.length ? 'Migraciones aplicadas: ' + pending.join(', ') : 'La base de datos está al día.');
} catch (error) {
  await client.query('ROLLBACK').catch(() => {});
  console.error('No fue posible ejecutar las migraciones:', error.message);
  process.exitCode = 1;
} finally {
  client.release();
  await pool.end();
}
