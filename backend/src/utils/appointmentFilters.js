import { HttpError } from './httpError.js';
import { isDate } from './dateParams.js';

export const APPOINTMENT_STATUSES = ['solicitada', 'confirmada', 'rechazada', 'cancelada', 'realizada'];

// Condiciones del historial de tutorías (RF-16). Agrega a `params` los valores y devuelve las
// condiciones SQL (siempre parametrizadas) con la numeración correcta.
//   ?estado=confirmada        estado de la cita
//   ?proximas=true            activas y futuras
//   ?desde=AAAA-MM-DD         fecha de la sesión (zona institucional), inclusive
//   ?hasta=AAAA-MM-DD         fecha de la sesión (zona institucional), inclusive
//   ?persona=texto            nombre de la otra persona: el mentor ve a sus mentorados, el
//                             mentorado ve a sus mentores y el administrador busca en ambos
export function buildAppointmentFilters(query = {}, { role, userId, timezone = 'America/Mexico_City', params = [] } = {}) {
  const conditions = [];
  const add = (value) => { params.push(value); return `$${params.length}`; };

  const estado = String(query.estado ?? '').trim();
  if (estado) {
    if (!APPOINTMENT_STATUSES.includes(estado)) throw new HttpError(400, 'El estado indicado no es válido.');
    conditions.push(`a.status = ${add(estado)}`);
  }
  if (query.proximas === 'true') conditions.push("a.status IN ('solicitada','confirmada') AND a.start_at >= NOW()");

  const from = String(query.desde ?? '').trim();
  if (from) {
    if (!isDate(from)) throw new HttpError(400, 'La fecha inicial no es válida (usa AAAA-MM-DD).');
    conditions.push(`(a.start_at AT TIME ZONE ${add(timezone)})::date >= ${add(from)}::date`);
  }
  const to = String(query.hasta ?? '').trim();
  if (to) {
    if (!isDate(to)) throw new HttpError(400, 'La fecha final no es válida (usa AAAA-MM-DD).');
    if (from && to < from) throw new HttpError(400, 'La fecha final no puede ser anterior a la inicial.');
    conditions.push(`(a.start_at AT TIME ZONE ${add(timezone)})::date <= ${add(to)}::date`);
  }

  const person = String(query.persona ?? '').trim();
  if (person) {
    const n = add(`%${person.replace(/[\\%_]/g, '\\$&')}%`);
    if (role !== 'admin' && userId) {
      const id = add(userId);
      conditions.push(`((a.mentor_id = ${id} AND mentee.full_name ILIKE ${n}) OR (a.mentee_id = ${id} AND mentor.full_name ILIKE ${n}))`);
    } else if (role === 'mentor') conditions.push(`mentee.full_name ILIKE ${n}`);
    else if (role === 'mentorado') conditions.push(`mentor.full_name ILIKE ${n}`);
    else conditions.push(`(mentor.full_name ILIKE ${n} OR mentee.full_name ILIKE ${n})`);
  }
  return conditions;
}
