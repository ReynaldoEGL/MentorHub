import test from 'node:test';
import assert from 'node:assert/strict';
import { parseTrustProxy } from '../src/utils/trustProxy.js';

test('sin valor: confía en un salto solo en producción', () => {
  assert.equal(parseTrustProxy(undefined, 'production'), 1);
  assert.equal(parseTrustProxy('', 'development'), false);
});

test('acepta número de saltos, true y false', () => {
  assert.equal(parseTrustProxy('2'), 2);
  assert.equal(parseTrustProxy('0'), false);
  assert.equal(parseTrustProxy('true'), true);
  assert.equal(parseTrustProxy('false', 'production'), false);
});

test('rechaza valores no válidos', () => {
  assert.throws(() => parseTrustProxy('muchos'), /TRUST_PROXY/);
  assert.throws(() => parseTrustProxy('-1'), /TRUST_PROXY/);
});
