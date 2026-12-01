import test from 'node:test';
import assert from 'node:assert/strict';
import { validateJwtSecret } from '../src/utils/secrets.js';

test('rechaza secretos ausentes, cortos y de ejemplo', () => {
  assert.match(validateJwtSecret(undefined), /no está configurado/);
  assert.match(validateJwtSecret(''), /no está configurado/);
  assert.match(validateJwtSecret('corto'), /al menos 32/);
  assert.match(validateJwtSecret('replace-with-at-least-32-random-characters'), /valor de ejemplo/);
  assert.match(validateJwtSecret('local-development-secret-change-before-deploy'), /valor de ejemplo/);
});

test('acepta un secreto largo y propio', () => {
  assert.equal(validateJwtSecret('d3f4a1c9b7e2468f90a5c1e7b3d6f204'), null);
});
