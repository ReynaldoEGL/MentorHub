import { pool } from '../db/pool.js';
import { HttpError } from '../utils/httpError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { notifyUser } from '../services/notifications.js';
import { buildPagination, parsePagination } from '../utils/pagination.js';
import { canEditOffering, canAssignMentee } from '../utils/accessRules.js';
import { HOLDING_STATUSES_SQL } from '../utils/appointmentRules.js';
import { isDate } from '../utils/dateParams.js';
import { buildAvailableOfferingsFilter } from '../utils/offeringFilters.js';
import { lockActiveRole } from '../utils/lockUser.js';
import { env } from '../config/env.js';
import {
  requireAvailability, requireNoMentorConflict, requireNoMenteeConflict,
  validateSessionTimes,
} from '../services/scheduling.js';

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

// Tema, modalidad y lugar ya los valida offeringSchema; aquí solo quedan las reglas de horario.
function validateOffer(body) {
  validateSessionTimes(body.start_at, body.end_at);
  return { topic: body.topic, modality: body.modality, location: body.location_or_link, startAt: body.start_at, endAt: body.end_at };
}

function assertId(value) {
  if (!uuidPattern.test(String(value || ''))) throw new HttpError(400, 'Identificador no válido.');
}

const offeringSelect = `
  SELECT o.*, u.full_name AS mentor_name,
      a.id AS appointment_id, a.status AS appointment_status,
      a.mentee_id, mentee.full_name AS mentee_name,
      a.assigned_at, a.assigned_by
  FROM tutoring_offerings o
  JOIN users u ON u.id = o.mentor_id
  LEFT JOIN appointments a ON a.offering_id = o.id AND a.status IN (${HOLDING_STATUSES_SQL})
  LEFT JOIN users mentee ON mentee.id = a.mentee_id`;

export const listOfferings = asyncHandler(async (req, res) => {
  const { page, limit, offset } = parsePagination(req.query);
  const params = [];
  const conditions = [];
  if (req.user.role === 'mentor') { params.push(req.user.id); conditions.push('o.mentor_id = $1'); }
  for (const [key, operator] of [['desde', '>='], ['hasta', '<=']]) {
    if (!req.query[key]) continue;
    const value = String(req.query[key]);
    if (!isDate(value)) throw new HttpError(400, 'Fecha inválida.');
    params.push(env.timezone, value);
    conditions.push(`(o.start_at AT TIME ZONE $${params.length-1})::date ${operator} $${params.length}::date`);
  }
  if (req.query.desde && req.query.hasta && req.query.desde > req.query.hasta) throw new HttpError(400, 'Rango inválido.');
  const where = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';
  const [list, total] = await Promise.all([
    pool.query(`${offeringSelect} ${where} ORDER BY o.start_at DESC, o.id LIMIT ${limit} OFFSET ${offset}`, params),
    pool.query(`SELECT COUNT(*)::int AS total FROM tutoring_offerings o ${where}`, params),
  ]);
  res.json({ offerings: list.rows, pagination: buildPagination(total.rows[0].total, page, limit) });
});

export const listAssignableMentees = asyncHandler(async (req, res) => {
  const { page, limit, offset } = parsePagination(req.query);
  const search = '%' + String(req.query.search ?? '').trim() + '%';
  const where = "WHERE role = 'mentorado' AND is_active = TRUE AND (full_name ILIKE $1 OR email ILIKE $1)";
  const [list, total] = await Promise.all([
    pool.query(`SELECT id, full_name, email FROM users ${where} ORDER BY full_name, id LIMIT $2 OFFSET $3`, [search, limit, offset]),
    pool.query(`SELECT COUNT(*)::int AS total FROM users ${where}`, [search]),
  ]);
  res.json({ mentees: list.rows, pagination: buildPagination(total.rows[0].total, page, limit) });
});

export const createOffering = asyncHandler(async (req, res) => {
  const { topic, modality, location, startAt, endAt } = validateOffer(req.body);
  const client = await pool.connect();
  let offering;
  try {
    await client.query('BEGIN');
    // El bloqueo de mentor serializa publicaciones y asignaciones para el mismo docente.
    await lockActiveRole(client, req.user.id, 'mentor');
    await requireAvailability(client, req.user.id, startAt, endAt);
    await requireNoMentorConflict(client, req.user.id, startAt, endAt);
    const result = await client.query(
      `INSERT INTO tutoring_offerings (mentor_id, topic, modality, location_or_link, start_at, end_at)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
      [req.user.id, topic, modality, location, startAt, endAt],
    );
    offering = result.rows[0];
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally { client.release(); }
  res.status(201).json({ offering });
});

export const updateOffering = asyncHandler(async (req, res) => {
  assertId(req.params.id);
  const { topic, modality, location, startAt, endAt } = validateOffer(req.body);
  const client = await pool.connect();
  let offering;
  try {
    await client.query('BEGIN');
    await lockActiveRole(client, req.user.id, 'mentor');
    const { rows } = await client.query('SELECT * FROM tutoring_offerings WHERE id = $1 FOR UPDATE', [req.params.id]);
    if (!canEditOffering(req.user, rows[0])) throw new HttpError(404, 'Tutoría no encontrada.');
    if (rows[0].status !== 'abierta') throw new HttpError(409, 'Esta tutoría fue cancelada.');
    const assigned = await client.query(`SELECT id FROM appointments WHERE offering_id = $1 AND status IN (${HOLDING_STATUSES_SQL})`, [req.params.id]);
    if (assigned.rowCount) throw new HttpError(409, 'Una tutoría con tutorado (solicitada o confirmada) no se puede editar. Resuélvela desde Mis tutorías.');
    await requireAvailability(client, req.user.id, startAt, endAt);
    await requireNoMentorConflict(client, req.user.id, startAt, endAt, req.params.id);
    const result = await client.query(
      `UPDATE tutoring_offerings SET topic = $1, modality = $2, location_or_link = $3,
          start_at = $4, end_at = $5, updated_at = NOW()
       WHERE id = $6 RETURNING *`,
      [topic, modality, location, startAt, endAt, req.params.id],
    );
    offering = result.rows[0];
    await client.query('COMMIT');
  } catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
  res.json({ offering });
});

export const cancelOffering = asyncHandler(async (req, res) => {
  assertId(req.params.id);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await lockActiveRole(client, req.user.id, 'mentor');
    const { rows } = await client.query('SELECT id, mentor_id, status FROM tutoring_offerings WHERE id = $1 FOR UPDATE', [req.params.id]);
    if (!canEditOffering(req.user, rows[0])) throw new HttpError(404, 'Tutoría no encontrada.');
    if (rows[0].status !== 'abierta') throw new HttpError(409, 'Esta tutoría ya está cancelada.');
    const assigned = await client.query(`SELECT id FROM appointments WHERE offering_id = $1 AND status IN (${HOLDING_STATUSES_SQL})`, [req.params.id]);
    if (assigned.rowCount) throw new HttpError(409, 'Una tutoría con tutorado (solicitada o confirmada) no se puede retirar. Rechaza o cancela primero la cita.');
    await client.query("UPDATE tutoring_offerings SET status = 'cancelada', updated_at = NOW() WHERE id = $1", [req.params.id]);
    await client.query('COMMIT');
  } catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
  res.json({ message: 'Tutoría retirada del catálogo de asignación.' });
});

// Crea la cita individual dentro de la transacción de asignación administrativa.
// Orden de bloqueo: oferta (lectura) -> usuarios ordenados -> oferta FOR UPDATE, igual que el
// resto de operaciones, para evitar carreras e interbloqueos entre peticiones concurrentes.
async function bookOffering(client, { offeringId, menteeId, status, actorId, auditAction }) {
  const { rows: offerRows } = await client.query('SELECT * FROM tutoring_offerings WHERE id = $1', [offeringId]);
  if (!offerRows[0]) throw new HttpError(404, 'Tutoría no encontrada.');
  for (const userId of [offerRows[0].mentor_id, menteeId].sort()) {
    await client.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [userId]);
  }
  const { rows } = await client.query('SELECT * FROM tutoring_offerings WHERE id = $1 FOR UPDATE', [offeringId]);
  const current = rows[0];
  if (current.status !== 'abierta') throw new HttpError(409, 'Esta tutoría ya no está disponible.');
  const existing = await client.query(`SELECT id FROM appointments WHERE offering_id = $1 AND status IN (${HOLDING_STATUSES_SQL})`, [offeringId]);
  if (existing.rowCount) throw new HttpError(409, 'Esta tutoría ya fue tomada. Actualiza la lista.');
  const users = await client.query('SELECT id, role, is_active FROM users WHERE id IN ($1,$2)', [current.mentor_id, menteeId]);
  const mentor = users.rows.find((u) => u.id === current.mentor_id);
  const mentee = users.rows.find((u) => u.id === menteeId);
  if (!mentor?.is_active || mentor.role !== 'mentor') throw new HttpError(409, 'El mentor ya no está disponible.');
  if (!mentee?.is_active || mentee.role !== 'mentorado') throw new HttpError(400, 'Selecciona un tutorado activo.');
  await requireAvailability(client, current.mentor_id, current.start_at, current.end_at);
  // Se excluye la oferta propia, pero se revisan todos los demás horarios ocupados.
  await requireNoMentorConflict(client, current.mentor_id, current.start_at, current.end_at, current.id);
  await requireNoMenteeConflict(client, menteeId, current.start_at, current.end_at);
  const byAdmin = auditAction === 'asignada';
  const result = await client.query(
    `INSERT INTO appointments
      (mentor_id, mentee_id, start_at, end_at, topic, modality, location_or_link,
       status, offering_id, assigned_by, assigned_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
    [current.mentor_id, menteeId, current.start_at, current.end_at, current.topic,
      current.modality, current.location_or_link, status, current.id,
      byAdmin ? actorId : null, byAdmin ? new Date() : null],
  );
  const appointment = result.rows[0];
  await client.query(
    `INSERT INTO tutoring_assignment_audit (appointment_id, offering_id, actor_id, mentee_id, action)
     VALUES ($1,$2,$3,$4,$5)`,
    [appointment.id, current.id, actorId, menteeId, auditAction],
  );
  return appointment;
}

async function runBooking(params) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const appointment = await bookOffering(client, params);
    await client.query('COMMIT');
    return appointment;
  } catch (error) {
    await client.query('ROLLBACK');
    if (error.code === '23505') throw new HttpError(409, 'Esta tutoría ya fue tomada. Actualiza la lista.');
    throw error;
  } finally { client.release(); }
}

export const assignOffering = asyncHandler(async (req, res) => {
  if (!canAssignMentee(req.user)) throw new HttpError(403, 'Solo administración puede asignar tutorados.');
  assertId(req.params.id);
  const menteeId = req.body.mentee_id;
  const appointment = await runBooking({ offeringId: req.params.id, menteeId, status: 'confirmada', actorId: req.user.id, auditAction: 'asignada' });
  await Promise.all([
    notifyUser(appointment.mentor_id, 'tutoria_asignada', `Se asignó un tutorado a tu tutoría: "${appointment.topic}".`, 'appointment', appointment.id, 'Tutoría asignada'),
    notifyUser(menteeId, 'tutoria_asignada', `Se te asignó la tutoría "${appointment.topic}".`, 'appointment', appointment.id, 'Tienes una nueva tutoría'),
  ]);
  res.status(201).json({ appointment });
});

// Tutorías que un mentorado puede reservar (calendario con filtros). Paginado; para llenar un
// calendario se piden rangos de fechas con ?desde=&hasta=&limit=100.
export const listAvailableOfferings = asyncHandler(async (req, res) => {
  const { page, limit, offset } = parsePagination(req.query);
  const { where, params } = buildAvailableOfferingsFilter(req.query, env.timezone);
  const from = 'FROM tutoring_offerings o JOIN users mentor ON mentor.id = o.mentor_id';
  const [list, total] = await Promise.all([
    pool.query(
      `SELECT o.id, o.mentor_id, mentor.full_name AS mentor_name, o.topic, o.modality, o.start_at, o.end_at,
         COALESCE((SELECT mp.areas FROM mentor_profiles mp WHERE mp.user_id = o.mentor_id), '{}') AS mentor_areas
       ${from} WHERE ${where} ORDER BY o.start_at, o.id LIMIT ${limit} OFFSET ${offset}`,
      params,
    ),
    pool.query(`SELECT COUNT(*)::int AS total ${from} WHERE ${where}`, params),
  ]);
  res.json({ offerings: list.rows, pagination: buildPagination(total.rows[0].total, page, limit) });
});
