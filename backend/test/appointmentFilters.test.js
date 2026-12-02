import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAppointmentFilters } from '../src/utils/appointmentFilters.js';

test('sin filtros no agrega condiciones', () => {
  const params = [];
  assert.deepEqual(buildAppointmentFilters({}, { role: 'admin', params }), []);
  assert.deepEqual(params, []);
});

test('numera los parámetros a partir de los que ya existen', () => {
  const params = ['id-del-usuario'];
  const conditions = buildAppointmentFilters({ estado: 'cancelada', desde: '2030-01-01', hasta: '2030-01-31' }, { role: 'mentor', timezone: 'America/Mexico_City', params });
  assert.deepEqual(params, ['id-del-usuario', 'cancelada', 'America/Mexico_City', '2030-01-01', 'America/Mexico_City', '2030-01-31']);
  assert.match(conditions[0], /a\.status = \$2/);
  assert.match(conditions[1], /\$3\)::date >= \$4::date/);
  assert.match(conditions[2], /\$5\)::date <= \$6::date/);
});

test('la búsqueda de persona depende del rol y escapa comodines', () => {
  let params = [];
  assert.match(buildAppointmentFilters({ persona: 'ana' }, { role: 'mentor', params })[0], /mentee\.full_name ILIKE \$1/);
  params = [];
  assert.match(buildAppointmentFilters({ persona: 'ana' }, { role: 'mentorado', params })[0], /mentor\.full_name ILIKE \$1/);
  params = [];
  assert.match(buildAppointmentFilters({ persona: 'ana' }, { role: 'admin', params })[0], /mentor\.full_name.*OR.*mentee\.full_name/);
  params = [];
  buildAppointmentFilters({ persona: '100%_x' }, { role: 'admin', params });
  assert.deepEqual(params, ['%100\\%\\_x%']);
});

test('rechaza estado y fechas no válidos', () => {
  assert.throws(() => buildAppointmentFilters({ estado: 'otra' }, {}), /estado/);
  assert.throws(() => buildAppointmentFilters({ desde: '1/1/2030' }, {}), /fecha inicial/);
  assert.throws(() => buildAppointmentFilters({ hasta: '2030-13-01' }, {}), /fecha final/);
  assert.throws(() => buildAppointmentFilters({ desde: '2030-02-02', hasta: '2030-02-01' }, {}), /anterior/);
});
