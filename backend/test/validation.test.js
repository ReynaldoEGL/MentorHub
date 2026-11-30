import test from 'node:test';
import assert from 'node:assert/strict';
import { validateBody } from '../src/middleware/validate.js';
import {
  registerSchema, loginSchema, forgotPasswordSchema, resetPasswordSchema, offeringSchema,
  assignSchema, roleSchema, activeSchema, appointmentStatusSchema,
} from '../src/validation/schemas.js';

const firstMessage = (schema, data) => {
  const result = schema.safeParse(data);
  return result.success ? null : result.error.issues[0].message;
};

test('registro: normaliza correo y nombre, y descarta campos extra', () => {
  const result = registerSchema.safeParse({ full_name: '  Ana Pérez ', email: '  ANA@Correo.MX ', password: 'Password123', role: 'admin' });
  assert.equal(result.success, true);
  assert.deepEqual(result.data, { full_name: 'Ana Pérez', email: 'ana@correo.mx', password: 'Password123' });
});

test('registro: mensajes en español para cada error', () => {
  const ok = { full_name: 'Ana Pérez', email: 'ana@correo.mx', password: 'Password123' };
  assert.equal(firstMessage(registerSchema, { ...ok, full_name: 'Al' }), 'El nombre debe tener entre 3 y 140 caracteres.');
  assert.equal(firstMessage(registerSchema, { ...ok, email: 'no-es-correo' }), 'Ingresa un correo válido.');
  assert.equal(firstMessage(registerSchema, { ...ok, password: 'corta' }), 'La contraseña debe tener al menos 8 caracteres.');
  assert.equal(firstMessage(registerSchema, { ...ok, password: 'x'.repeat(73) }), 'La contraseña no puede superar los 72 bytes.');
  assert.equal(firstMessage(registerSchema, { ...ok, password: 12345678 }), 'La contraseña debe tener al menos 8 caracteres.');
  assert.equal(firstMessage(registerSchema, {}), 'El nombre debe tener entre 3 y 140 caracteres.');
});

test('login y recuperación: exigen los datos pero no el formato del correo', () => {
  assert.equal(loginSchema.safeParse({ email: ' A@b.c ', password: 'x' }).data.email, 'a@b.c');
  assert.equal(firstMessage(loginSchema, { email: '', password: 'x' }), 'Ingresa tu correo.');
  assert.equal(firstMessage(loginSchema, { email: 'a@b.c' }), 'Ingresa tu contraseña.');
  assert.equal(forgotPasswordSchema.safeParse({ email: 'Cualquier cosa' }).success, true);
  assert.equal(firstMessage(forgotPasswordSchema, {}), 'Ingresa tu correo.');
});

test('restablecer contraseña: token y contraseña', () => {
  assert.equal(resetPasswordSchema.safeParse({ token: 'a'.repeat(64), password: 'Password123' }).success, true);
  assert.equal(firstMessage(resetPasswordSchema, { token: 'corto', password: 'Password123' }), 'El token o la contraseña no cumplen los requisitos.');
});

test('tutoría: valida tema, modalidad y lugar; el lugar es opcional', () => {
  const ok = { topic: ' Álgebra ', modality: 'en_linea', start_at: '2026-12-01T16:00:00.000Z', end_at: '2026-12-01T17:00:00.000Z' };
  const parsed = offeringSchema.safeParse(ok);
  assert.equal(parsed.success, true);
  assert.equal(parsed.data.topic, 'Álgebra');
  assert.equal(parsed.data.location_or_link, '');
  assert.equal(firstMessage(offeringSchema, { ...ok, topic: 'ab' }), 'El tema debe tener entre 3 y 180 caracteres.');
  assert.equal(firstMessage(offeringSchema, { ...ok, modality: 'telepatia' }), 'Selecciona una modalidad válida.');
  assert.equal(firstMessage(offeringSchema, { ...ok, location_or_link: 'x'.repeat(2001) }), 'El lugar o enlace no puede superar 2000 caracteres.');
  assert.equal(firstMessage(offeringSchema, { ...ok, start_at: undefined }), 'Indica la fecha y hora de inicio.');
});

test('asignación, rol, activo y estado de cita', () => {
  assert.equal(assignSchema.safeParse({ mentee_id: '3f2c1b9a-8d7e-4f6a-9b5c-1a2b3c4d5e6f' }).success, true);
  assert.equal(firstMessage(assignSchema, { mentee_id: 'abc' }), 'Selecciona un tutorado válido.');
  assert.equal(roleSchema.safeParse({ role: 'mentor' }).success, true);
  assert.equal(firstMessage(roleSchema, { role: 'root' }), 'El rol indicado no es válido.');
  assert.equal(activeSchema.safeParse({ is_active: false }).success, true);
  assert.equal(firstMessage(activeSchema, { is_active: 'no' }), 'El estado activo debe ser verdadero o falso.');
  assert.equal(appointmentStatusSchema.safeParse({ status: 'cancelada', force: true }).success, true);
  assert.equal(firstMessage(appointmentStatusSchema, { status: 'cancelada', force: 'true' }), 'force debe ser verdadero o falso.');
  assert.equal(firstMessage(appointmentStatusSchema, { status: 'borrada' }), 'El estado indicado no es válido.');
});

test('validateBody: reemplaza req.body, trata body ausente como vacío y responde 400 con código', () => {
  const run = (body) => {
    const req = { body };
    let outcome;
    validateBody(loginSchema)(req, {}, (error) => { outcome = error ?? 'ok'; });
    return { req, outcome };
  };
  const good = run({ email: ' X@Y.Z ', password: 'p', extra: 1 });
  assert.equal(good.outcome, 'ok');
  assert.deepEqual(good.req.body, { email: 'x@y.z', password: 'p' });
  const missing = run(undefined);
  assert.equal(missing.outcome.status, 400);
  assert.equal(missing.outcome.code, 'VALIDACION');
  assert.equal(missing.outcome.message, 'Ingresa tu correo.');
});
