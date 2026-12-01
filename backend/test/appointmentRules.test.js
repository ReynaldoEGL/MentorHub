import test from 'node:test';
import assert from 'node:assert/strict';
import { canCancelAppointment, canTransitionAppointment, hoursUntil } from '../src/utils/appointmentRules.js';

test('solo permite las transiciones válidas del ciclo de una mentoría', () => {
  assert.equal(canTransitionAppointment('solicitada', 'confirmada'), true);
  assert.equal(canTransitionAppointment('solicitada', 'rechazada'), true);
  assert.equal(canTransitionAppointment('confirmada', 'realizada'), true);
  assert.equal(canTransitionAppointment('realizada', 'confirmada'), false);
  assert.equal(canTransitionAppointment('cancelada', 'confirmada'), false);
});

test('permite cancelar con al menos 24 horas de anticipación', () => {
  const now = new Date('2026-11-10T12:00:00.000Z');
  assert.equal(canCancelAppointment('2026-11-11T12:00:00.000Z', now), true);
  assert.equal(canCancelAppointment('2026-11-11T11:59:59.000Z', now), false);
});

test('calcula las horas que faltan para el inicio', () => {
  const now = new Date('2026-11-10T12:00:00.000Z');
  assert.equal(hoursUntil('2026-11-10T18:00:00.000Z', now), 6);
  assert.equal(hoursUntil('2026-11-10T10:00:00.000Z', now), -2);
  assert.ok(Number.isNaN(hoursUntil('no-es-fecha', now)));
});

test('una tutoría ya iniciada o con fecha inválida no se puede cancelar sin forzar', () => {
  const now = new Date('2026-11-10T12:00:00.000Z');
  assert.equal(canCancelAppointment('2026-11-10T11:00:00.000Z', now), false);
  assert.equal(canCancelAppointment('no-es-fecha', now), false);
  assert.equal(canCancelAppointment('2026-11-10T18:00:00.000Z', now, 6), true);
});
