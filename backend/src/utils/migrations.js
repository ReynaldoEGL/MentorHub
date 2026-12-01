// Archivos de migración válidos: 001_nombre.sql, 002_otro.sql… (ordenados por nombre).
export function listMigrationFiles(filenames) {
  return filenames.filter((name) => /^\d+_.+\.sql$/.test(name)).sort();
}

// Migraciones que todavía no se han aplicado, en el orden en que deben ejecutarse.
export function pendingMigrations(filenames, applied) {
  const done = new Set(applied);
  return listMigrationFiles(filenames).filter((name) => !done.has(name));
}
