import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { pool } from './pool.js';
import { pendingMigrations } from '../utils/migrations.js';

const here = dirname(fileURLToPath(import.meta.url));
// Número arbitrario pero fijo: impide que dos instancias migren al mismo tiempo.
const MIGRATION_LOCK_ID = 727_001;

const client = await pool.connect();
let inTransaction = false;
try {
  await client.query('SELECT pg_advisory_lock($1)', [MIGRATION_LOCK_ID]);
  await client.query(
    `CREATE TABLE IF NOT EXISTS schema_migrations (
       filename TEXT PRIMARY KEY,
       applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
     )`,
  );
  const migrationsPath = resolve(here, '../../migrations');
  const { rows } = await client.query('SELECT filename FROM schema_migrations');
  const pending = pendingMigrations(await readdir(migrationsPath), rows.map((row) => row.filename));
  if (!pending.length) console.log('La base de datos está al día: no hay migraciones pendientes.');
  for (const filename of pending) {
    const sql = await readFile(resolve(migrationsPath, filename), 'utf8');
    // Cada migración corre en su propia transacción: o se aplica completa o no se aplica.
    await client.query('BEGIN');
    inTransaction = true;
    await client.query(sql);
    await client.query('INSERT INTO schema_migrations (filename) VALUES ($1)', [filename]);
    await client.query('COMMIT');
    inTransaction = false;
    console.log(`Migración ${filename} aplicada.`);
  }
} catch (error) {
  if (inTransaction) await client.query('ROLLBACK').catch(() => {});
  console.error('No fue posible ejecutar las migraciones:', error.message);
  process.exitCode = 1;
} finally {
  await client.query('SELECT pg_advisory_unlock($1)', [MIGRATION_LOCK_ID]).catch(() => {});
  client.release();
  await pool.end();
}
