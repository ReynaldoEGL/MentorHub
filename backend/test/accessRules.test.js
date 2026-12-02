import test from 'node:test';
import assert from 'node:assert/strict';
import { canViewAppointment, canEditOffering, canAssignMentee, canReserveOffering,
  canResolveRequest, cancellationActor, canRescheduleAppointment, cancellationFreesOffering } from '../src/utils/accessRules.js';

const appointment = { mentor_id: 'mentor-1', mentee_id: 'mentee-1' };
const offering = { mentor_id: 'mentor-1' };

test('administración puede consultar citas ajenas, pero no es mentor ni tutorado', () => {
  assert.equal(canViewAppointment({ id: 'admin-1', role: 'admin' }, appointment), true);
  assert.equal(canEditOffering({ id: 'admin-1', role: 'admin' }, offering), false);
  assert.equal(canAssignMentee({ id: 'admin-1', role: 'admin' }), true);
});

test('un mentor solo consulta sus citas y modifica sus ofertas', () => {
  assert.equal(canViewAppointment({ id: 'mentor-1', role: 'mentor' }, appointment), true);
  assert.equal(canViewAppointment({ id: 'mentor-2', role: 'mentor' }, appointment), false);
  assert.equal(canEditOffering({ id: 'mentor-1', role: 'mentor' }, offering), true);
  assert.equal(canEditOffering({ id: 'mentor-2', role: 'mentor' }, offering), false);
  assert.equal(canAssignMentee({ id: 'mentor-1', role: 'mentor' }), false);
});

test('un tutorado solo consulta sus propias citas y no asigna estudiantes', () => {
  assert.equal(canViewAppointment({ id: 'mentee-1', role: 'mentorado' }, appointment), true);
  assert.equal(canViewAppointment({ id: 'mentee-2', role: 'mentorado' }, appointment), false);
  assert.equal(canEditOffering({ id: 'mentee-1', role: 'mentorado' }, offering), false);
  assert.equal(canAssignMentee({ id: 'mentee-1', role: 'mentorado' }), false);
});

test('los permisos nunca aceptan usuarios inexistentes', () => {
  assert.equal(canViewAppointment(null, appointment), false);
  assert.equal(canAssignMentee(null), false);
  assert.equal(canEditOffering(null, offering), false);
});

test('solo un mentorado puede reservar tutorías', () => {
  assert.equal(canReserveOffering({ id: 'mentee-1', role: 'mentorado' }), true);
  assert.equal(canReserveOffering({ id: 'mentor-1', role: 'mentor' }), false);
  assert.equal(canReserveOffering({ id: 'admin-1', role: 'admin' }), false);
  assert.equal(canReserveOffering(null), false);
});

const cita = { mentor_id: 'mentor-1', mentee_id: 'mentee-1' };

test('solo el mentor de la cita confirma o rechaza la solicitud', () => {
  assert.equal(canResolveRequest({ id: 'mentor-1', role: 'mentor' }, cita), true);
  assert.equal(canResolveRequest({ id: 'mentor-2', role: 'mentor' }, cita), false);
  assert.equal(canResolveRequest({ id: 'mentee-1', role: 'mentorado' }, cita), false);
  assert.equal(canResolveRequest({ id: 'admin-1', role: 'admin' }, cita), false);
});

test('quién puede cancelar una cita', () => {
  assert.equal(cancellationActor({ id: 'a', role: 'admin' }, cita), 'admin');
  assert.equal(cancellationActor({ id: 'mentor-1', role: 'mentor' }, cita), 'mentor');
  assert.equal(cancellationActor({ id: 'mentee-1', role: 'mentorado' }, cita), 'mentorado');
  assert.equal(cancellationActor({ id: 'mentor-2', role: 'mentor' }, cita), null);
  assert.equal(cancellationActor({ id: 'mentee-2', role: 'mentorado' }, cita), null);
});

test('reprogramar: administración o el mentor de la cita, nunca el mentorado', () => {
  assert.equal(canRescheduleAppointment({ id: 'a', role: 'admin' }, cita), true);
  assert.equal(canRescheduleAppointment({ id: 'mentor-1', role: 'mentor' }, cita), true);
  assert.equal(canRescheduleAppointment({ id: 'mentor-2', role: 'mentor' }, cita), false);
  assert.equal(canRescheduleAppointment({ id: 'mentee-1', role: 'mentorado' }, cita), false);
});

test('solo la cancelación del mentorado libera la tutoría publicada', () => {
  assert.equal(cancellationFreesOffering('mentorado'), true);
  assert.equal(cancellationFreesOffering('mentor'), false);
  assert.equal(cancellationFreesOffering('admin'), false);
});
