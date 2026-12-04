import test from 'node:test';
import assert from 'node:assert/strict';
import { availabilitySchema, documentReviewSchema, rescheduleSchema, appointmentStatusSchema } from '../src/validation/schemas.js';
import { parsePagination } from '../src/utils/pagination.js';
import { validateSessionWindow } from '../src/utils/sessionTimeRules.js';

test('disponibilidad: no permite fechas imposibles, días inválidos o doble modo', () => {
  const block = { weekday: 1, start_time: '08:00', end_time: '10:00' };
  assert.ok(availabilitySchema.safeParse(block).success);
  assert.ok(!availabilitySchema.safeParse({ ...block, specific_date: '2026-12-04' }).success);
  assert.ok(!availabilitySchema.safeParse({ ...block, weekday: 7 }).success);
  assert.ok(!availabilitySchema.safeParse({ ...block, weekday: null, specific_date:'2026-02-30' }).success);
  assert.ok(!availabilitySchema.safeParse({ ...block, end_time: '07:00' }).success);
});
test('documentos: exige versión y comentario de corrección', () => {
  const delivery_version = '3f2c1b9a-8d7e-4f6a-9b5c-1a2b3c4d5e6f';
  assert.ok(documentReviewSchema.safeParse({ status:'aceptado', delivery_version }).success);
  assert.ok(!documentReviewSchema.safeParse({ status:'aceptado' }).success);
  assert.ok(!documentReviewSchema.safeParse({ status:'rechazado', delivery_version }).success);
  assert.ok(documentReviewSchema.safeParse({ status:'rechazado', delivery_version,comment:'Revisar' }).success);
});
test('cambio de estado no acepta notas; se guardan por una ruta propia', () => {
  assert.deepEqual(appointmentStatusSchema.parse({ status:'confirmada', notes:'inyectadas' }), {status:'confirmada'});
});
test('reprogramación exige instantes con zona horaria y precisión de minutos', () => {
  const start_at='2027-01-01T16:00:00Z', end_at='2027-01-01T17:00:00Z';
  assert.ok(rescheduleSchema.safeParse({ start_at,end_at }).success);
  assert.ok(!rescheduleSchema.safeParse({start_at:'2027-01-01T10:00',end_at}).success);
  assert.throws(() => validateSessionWindow('2027-01-01T16:00:01Z',end_at,'America/Mexico_City',new Date('2026-01-01')), /minutos/);
});
test('paginación extrema no genera OFFSET infinito', () => {
  const result = parsePagination({ page:'999999999999999',limit:'9999999999' });
  assert.ok(Number.isSafeInteger(result.offset));
  assert.ok(result.offset<=100000000);
});
