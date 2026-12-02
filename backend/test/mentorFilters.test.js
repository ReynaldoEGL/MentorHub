import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMentorFilter } from '../src/utils/mentorFilters.js';

test('sin filtros solo exige mentores activos', () => {
  const { where, params } = buildMentorFilter({});
  assert.deepEqual(params, []);
  assert.match(where, /u\.role = 'mentor'/);
  assert.match(where, /is_active = TRUE/);
});

test('el texto de búsqueda se parametriza y no se inyecta en el SQL', () => {
  const { where, params } = buildMentorFilter({ search: "  x'; DROP TABLE users;--  " });
  assert.deepEqual(params, ["%x'; DROP TABLE users;--%"]);
  assert.ok(!where.includes('DROP'));
});

test('el área se compara en minúsculas y con el número de parámetro correcto', () => {
  const { where, params } = buildMentorFilter({ search: 'ana', area: ' Matemáticas ' });
  assert.deepEqual(params, ['%ana%', 'matemáticas']);
  assert.match(where, /lower\(item\) = \$2/);
});
