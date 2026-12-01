import test from 'node:test';
import assert from 'node:assert/strict';
import { listMigrationFiles, pendingMigrations } from '../src/utils/migrations.js';

const files = ['002_tutorias.sql', 'README.md', '001_initial.sql', '010_futura.sql', 'notas.sql', '003_x.sql'];

test('solo toma archivos NNN_nombre.sql y los ordena', () => {
  assert.deepEqual(listMigrationFiles(files), ['001_initial.sql', '002_tutorias.sql', '003_x.sql', '010_futura.sql']);
});

test('devuelve únicamente las migraciones pendientes, en orden', () => {
  assert.deepEqual(pendingMigrations(files, ['001_initial.sql']), ['002_tutorias.sql', '003_x.sql', '010_futura.sql']);
  assert.deepEqual(pendingMigrations(files, ['001_initial.sql', '002_tutorias.sql', '003_x.sql', '010_futura.sql']), []);
  assert.deepEqual(pendingMigrations([], []), []);
});
