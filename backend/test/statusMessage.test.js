import test from 'node:test';
import assert from 'node:assert/strict';
import { statusChangeMessage } from '../src/utils/appointmentRules.js';

test('el mensaje nombra a quien actuó y la acción', () => {
  assert.equal(statusChangeMessage('confirmada', 'Álgebra', 'Ana'), 'Ana confirmó la tutoría "Álgebra".');
  assert.equal(statusChangeMessage('rechazada', 'Álgebra', 'Ana'), 'Ana rechazó la tutoría "Álgebra".');
  assert.equal(statusChangeMessage('cancelada', 'Álgebra', 'Administración'), 'Administración canceló la tutoría "Álgebra".');
});
