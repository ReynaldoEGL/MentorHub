import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAvailableOfferingsFilter } from '../src/utils/offeringFilters.js';
import { HOLDING_STATUSES } from '../src/utils/appointmentRules.js';

test('sin filtros: solo tutorías abiertas, futuras y libres', () => {
  const { where, params } = buildAvailableOfferingsFilter({});
  assert.deepEqual(params, []);
  assert.match(where, /o\.status = 'abierta'/);
  assert.match(where, /o\.start_at > NOW\(\)/);
  assert.match(where, /NOT EXISTS/);
});

test('una cita rechazada o cancelada no ocupa la tutoría', () => {
  assert.deepEqual(HOLDING_STATUSES, ['solicitada', 'confirmada', 'realizada']);
  const { where } = buildAvailableOfferingsFilter({});
  assert.ok(!where.includes("'rechazada'") && !where.includes("'cancelada'"));
});

test('los parámetros se numeran en orden con todos los filtros', () => {
  const mentor = '3f1c9e0a-1b2c-4d3e-8f4a-5b6c7d8e9f01';
  const { where, params } = buildAvailableOfferingsFilter(
    { mentor, area: ' Física ', modalidad: 'en_linea', desde: '2030-01-10', hasta: '2030-01-20' }, 'America/Mexico_City',
  );
  assert.deepEqual(params, [mentor, 'física', 'en_linea', 'America/Mexico_City', '2030-01-10', 'America/Mexico_City', '2030-01-20']);
  assert.match(where, /\$7::date/);
});

test('rechaza valores inválidos', () => {
  assert.throws(() => buildAvailableOfferingsFilter({ mentor: 'abc' }), /mentor/);
  assert.throws(() => buildAvailableOfferingsFilter({ modalidad: 'x' }), /modalidad/);
  assert.throws(() => buildAvailableOfferingsFilter({ desde: '10/01/2030' }), /fecha inicial/);
  assert.throws(() => buildAvailableOfferingsFilter({ hasta: '2030-02-31' }), /fecha final/);
  assert.throws(() => buildAvailableOfferingsFilter({ desde: '2030-02-10', hasta: '2030-02-01' }), /anterior/);
});
