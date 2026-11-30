import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPagination, parsePagination } from '../src/utils/pagination.js';

test('usa valores por defecto cuando no hay parámetros', () => {
  assert.deepEqual(parsePagination({}), { page: 1, limit: 20, offset: 0 });
  assert.deepEqual(parsePagination(undefined), { page: 1, limit: 20, offset: 0 });
});

test('calcula el desplazamiento según la página', () => {
  assert.deepEqual(parsePagination({ page: '3', limit: '10' }), { page: 3, limit: 10, offset: 20 });
});

test('corrige valores inválidos y limita el máximo', () => {
  assert.deepEqual(parsePagination({ page: '0', limit: '-5' }), { page: 1, limit: 1, offset: 0 });
  assert.deepEqual(parsePagination({ page: 'abc', limit: 'x' }), { page: 1, limit: 20, offset: 0 });
  assert.equal(parsePagination({ limit: '5000' }).limit, 100);
  assert.equal(parsePagination({ limit: '5000' }, { maxLimit: 50 }).limit, 50);
  assert.equal(parsePagination({}, { defaultLimit: 12 }).limit, 12);
});

test('arma el objeto de paginación con al menos una página', () => {
  assert.deepEqual(buildPagination(45, 2, 20), { page: 2, limit: 20, total: 45, totalPages: 3 });
  assert.deepEqual(buildPagination(0, 1, 20), { page: 1, limit: 20, total: 0, totalPages: 1 });
  assert.equal(buildPagination(40, 1, 20).totalPages, 2);
});
