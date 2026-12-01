import test from 'node:test';
import assert from 'node:assert/strict';
import { buildEmailText, createNotifier } from '../src/services/notifications.js';

const silent = { error() {} };

function fakeDb({ failInsert = false, email = 'a@test.mx' } = {}) {
  const calls = [];
  const query = async (text, params) => {
    calls.push({ text, params });
    if (text.startsWith('INSERT')) {
      if (failInsert) throw new Error('base caída');
      return { rows: [{ id: 'n1' }] };
    }
    return { rows: email ? [{ email }] : [] };
  };
  return { query, calls };
}

test('guarda el aviso y envía el correo con enlace', async () => {
  const db = fakeDb();
  const sent = [];
  const notify = createNotifier({ query: db.query, send: async (m) => { sent.push(m); return true; }, baseUrl: 'https://app.test', logger: silent });
  const result = await notify('u1', 'tipo', 'Hola', 'appointment', 'c1', 'Asunto');
  assert.deepEqual(result, { id: 'n1' });
  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, 'a@test.mx');
  assert.equal(sent[0].subject, 'Asunto');
  assert.match(sent[0].text, /https:\/\/app\.test\/app\/citas\/c1/);
});

test('no envía correo si no se indica asunto', async () => {
  const db = fakeDb();
  let sent = 0;
  const notify = createNotifier({ query: db.query, send: async () => { sent += 1; }, baseUrl: 'x', logger: silent });
  await notify('u1', 'tipo', 'Hola');
  assert.equal(sent, 0);
});

test('un servidor de correo que nunca responde no retrasa la respuesta', async () => {
  const db = fakeDb();
  const notify = createNotifier({ query: db.query, send: () => new Promise(() => {}), baseUrl: 'x', logger: silent });
  const result = await Promise.race([
    notify('u1', 'tipo', 'Hola', null, null, 'Asunto'),
    new Promise((resolve) => setTimeout(() => resolve('bloqueado'), 500)),
  ]);
  assert.deepEqual(result, { id: 'n1' });
});

test('si el envío falla o lanza error, no se propaga', async () => {
  const db = fakeDb();
  const errors = [];
  const logger = { error: (...a) => errors.push(a.join(' ')) };
  const rejecting = createNotifier({ query: db.query, send: async () => { throw new Error('smtp'); }, baseUrl: 'x', logger });
  await assert.doesNotReject(() => rejecting('u1', 't', 'm', null, null, 'A'));
  const throwing = createNotifier({ query: db.query, send: () => { throw new Error('sync'); }, baseUrl: 'x', logger });
  await assert.doesNotReject(() => throwing('u1', 't', 'm', null, null, 'A'));
  await new Promise((r) => setImmediate(r));
  assert.ok(errors.length >= 2);
});

test('si falla guardar el aviso, no se propaga el error y devuelve null', async () => {
  const db = fakeDb({ failInsert: true });
  const notify = createNotifier({ query: db.query, send: async () => true, baseUrl: 'x', logger: silent });
  assert.equal(await notify('u1', 't', 'm'), null);
});

test('arma el texto del correo según el recurso', () => {
  assert.equal(buildEmailText('Hola', 'appointment', 'c1', 'https://a.test'), 'Hola\n\nAbrir en MentorHub: https://a.test/app/citas/c1');
  assert.equal(buildEmailText('Hola', 'document_request', 'd1', 'https://a.test'), 'Hola\n\nAbrir en MentorHub: https://a.test/app/documentos');
  assert.equal(buildEmailText('Hola', null, null, 'https://a.test'), 'Hola');
});
