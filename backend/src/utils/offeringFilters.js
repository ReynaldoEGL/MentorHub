import { HttpError } from './httpError.js';
import { HOLDING_STATUSES_SQL } from './appointmentRules.js';

// Valida formato y que el día exista (rechaza 2030-02-31).
const isDate = (value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
};
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

// WHERE de las tutorías disponibles para reservar (RF-05). Solo salen tutorías abiertas,
// futuras, de mentores activos y sin una cita que las ocupe.
// Filtros: area, mentor, desde / hasta (YYYY-MM-DD en la zona institucional), modalidad.
export function buildAvailableOfferingsFilter(query = {}, timezone = 'America/Mexico_City') {
  const params = [];
  const add = (value) => { params.push(value); return `$${params.length}`; };
  const conditions = [
    "o.status = 'abierta'",
    'o.start_at > NOW()',
    "mentor.is_active = TRUE AND mentor.role = 'mentor'",
    `NOT EXISTS (SELECT 1 FROM appointments a WHERE a.offering_id = o.id AND a.status IN (${HOLDING_STATUSES_SQL}))`,
  ];
  const mentor = String(query.mentor ?? '').trim();
  if (mentor) {
    if (!uuidPattern.test(mentor)) throw new HttpError(400, 'El mentor indicado no es válido.');
    conditions.push(`o.mentor_id = ${add(mentor)}`);
  }
  const area = String(query.area ?? '').trim();
  if (area) {
    conditions.push(`EXISTS (SELECT 1 FROM mentor_profiles mp, unnest(mp.areas) AS item
      WHERE mp.user_id = o.mentor_id AND lower(item) = ${add(area.toLowerCase())})`);
  }
  const modality = String(query.modalidad ?? '').trim();
  if (modality) {
    if (!['presencial', 'en_linea'].includes(modality)) throw new HttpError(400, 'La modalidad indicada no es válida.');
    conditions.push(`o.modality = ${add(modality)}`);
  }
  const from = String(query.desde ?? '').trim();
  if (from) {
    if (!isDate(from)) throw new HttpError(400, 'La fecha inicial no es válida (usa AAAA-MM-DD).');
    conditions.push(`(o.start_at AT TIME ZONE ${add(timezone)})::date >= ${add(from)}::date`);
  }
  const to = String(query.hasta ?? '').trim();
  if (to) {
    if (!isDate(to)) throw new HttpError(400, 'La fecha final no es válida (usa AAAA-MM-DD).');
    if (from && to < from) throw new HttpError(400, 'La fecha final no puede ser anterior a la inicial.');
    conditions.push(`(o.start_at AT TIME ZONE ${add(timezone)})::date <= ${add(to)}::date`);
  }
  return { where: conditions.join(' AND '), params };
}
