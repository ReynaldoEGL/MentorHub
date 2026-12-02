import { pool } from '../db/pool.js';
import { HttpError } from '../utils/httpError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { notifyUser } from '../services/notifications.js';
import {
  canViewAppointment, canResolveRequest, cancellationActor, canRescheduleAppointment, cancellationFreesOffering,
} from '../utils/accessRules.js';
import { canCancelAppointment, hoursUntil, statusChangeMessage } from '../utils/appointmentRules.js';
import { env } from '../config/env.js';
import { buildPagination, parsePagination } from '../utils/pagination.js';
import {
  requireAvailability, requireNoMentorConflict, requireNoMenteeConflict,
  validateSessionTimes,
} from '../services/scheduling.js';

const appointmentSelect = `
  SELECT a.*, mentor.full_name AS mentor_name, mentee.full_name AS mentee_name
  FROM appointments a
  JOIN users mentor ON mentor.id = a.mentor_id
  JOIN users mentee ON mentee.id = a.mentee_id`;

const APPOINTMENT_STATUSES = ['solicitada', 'confirmada', 'rechazada', 'cancelada', 'realizada'];

// Filtros: ?estado=confirmada  ?proximas=true (activas y futuras, de la más cercana a la más lejana)
// Paginación: ?page=1&limit=20. `summary` cuenta TODAS las tutorías del usuario sin filtros.
export const listAppointments = asyncHandler(async (req, res) => {
  const { page, limit, offset } = parsePagination(req.query);
  const scopeParams = [];
  const scope = [];
  if (req.user.role === 'mentor') { scopeParams.push(req.user.id); scope.push(`a.mentor_id = $${scopeParams.length}`); }
  else if (req.user.role === 'mentorado') { scopeParams.push(req.user.id); scope.push(`a.mentee_id = $${scopeParams.length}`); }

  const params = [...scopeParams];
  const conditions = [...scope];
  const estado = String(req.query.estado ?? '');
  if (estado) {
    if (!APPOINTMENT_STATUSES.includes(estado)) throw new HttpError(400, 'El estado indicado no es válido.');
    params.push(estado);
    conditions.push(`a.status = $${params.length}`);
  }
  const upcoming = req.query.proximas === 'true';
  if (upcoming) conditions.push("a.status IN ('solicitada','confirmada') AND a.start_at >= NOW()");
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const order = upcoming ? 'a.start_at ASC, a.id' : 'a.start_at DESC, a.id';

  const [list, total, summary] = await Promise.all([
    pool.query(`${appointmentSelect} ${where} ORDER BY ${order} LIMIT ${limit} OFFSET ${offset}`, params),
    pool.query(`SELECT COUNT(*)::int AS total FROM appointments a ${where}`, params),
    pool.query(
      `SELECT a.status, COUNT(*)::int AS total FROM appointments a
       ${scope.length ? `WHERE ${scope.join(' AND ')}` : ''} GROUP BY a.status`,
      scopeParams,
    ),
  ]);
  const counts = Object.fromEntries(APPOINTMENT_STATUSES.map((status) => [status, 0]));
  for (const row of summary.rows) counts[row.status] = row.total;
  res.json({
    appointments: list.rows,
    pagination: buildPagination(total.rows[0].total, page, limit),
    summary: { total: Object.values(counts).reduce((a, b) => a + b, 0), ...counts },
  });
});

export const getAppointment = asyncHandler(async (req, res) => {
  const { rows } = await pool.query(`${appointmentSelect} WHERE a.id = $1`, [req.params.id]);
  const appointment = rows[0];
  if (!appointment) throw new HttpError(404, 'Mentoría no encontrada.');
  if (!canViewAppointment(req.user, appointment)) {
    throw new HttpError(403, 'No tienes acceso a esta tutoría.');
  }
  res.json({ appointment });
});

export const updateAppointmentStatus = asyncHandler(async (req, res) => {
  const nextStatus = req.body.status;
  const client = await pool.connect();
  let appointment;
  let cancelledBy = null;
  try {
    await client.query('BEGIN');
    const beforeLock = await client.query('SELECT mentor_id, mentee_id FROM appointments WHERE id = $1', [req.params.id]);
    if (!beforeLock.rows[0]) throw new HttpError(404, 'Tutoría no encontrada.');
    // Mismo orden de bloqueo que publicar, asignar y reprogramar: evita carreras.
    for (const userId of [beforeLock.rows[0].mentor_id, beforeLock.rows[0].mentee_id].sort()) {
      await client.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [userId]);
    }
    const result = await client.query('SELECT * FROM appointments WHERE id = $1 FOR UPDATE', [req.params.id]);
    const item = result.rows[0];
    if (!item) throw new HttpError(404, 'Tutoría no encontrada.');
    let auditAction = null;
    let auditDetails = {};
    if (nextStatus === 'realizada') {
      if (req.user.role !== 'mentor' || req.user.id !== item.mentor_id) {
        throw new HttpError(403, 'Solo el mentor asignado puede marcar la tutoría como realizada.');
      }
      if (item.status !== 'confirmada') throw new HttpError(409, 'La tutoría debe estar confirmada.');
      if (new Date(item.end_at) > new Date()) throw new HttpError(400, 'La tutoría podrá marcarse realizada después de su hora de término.');
    } else if (['confirmada', 'rechazada'].includes(nextStatus)) {
      if (canResolveRequest(req.user, item)) {
        // El mentor responde a la solicitud de un mentorado (RF-07).
        if (item.status !== 'solicitada') throw new HttpError(409, 'Esta solicitud ya fue resuelta.');
        if (nextStatus === 'confirmada') {
          if (new Date(item.start_at) <= new Date()) throw new HttpError(409, 'La tutoría ya comenzó. Rechaza la solicitud.');
          await requireNoMentorConflict(client, item.mentor_id, item.start_at, item.end_at, item.offering_id, item.id);
          await requireNoMenteeConflict(client, item.mentee_id, item.start_at, item.end_at, item.id);
          if (!item.offering_id) await requireAvailability(client, item.mentor_id, item.start_at, item.end_at);
        }
        auditAction = nextStatus;
      } else if (req.user.role === 'admin') {
        if (item.offering_id || item.status !== 'solicitada') throw new HttpError(409, 'Solo se pueden resolver las solicitudes anteriores a esta actualización.');
        auditAction = nextStatus === 'confirmada' ? 'confirmada_legacy' : 'rechazada_legacy';
        if (nextStatus === 'confirmada') {
          await validateForLegacyConfirmation(client, item);
        }
      } else {
        throw new HttpError(403, 'Solo el mentor de la tutoría puede confirmar o rechazar la solicitud.');
      }
    } else if (nextStatus === 'cancelada') {
      cancelledBy = cancellationActor(req.user, item);
      if (!cancelledBy) throw new HttpError(403, 'No puedes cancelar esta tutoría.');
      if (!['confirmada', 'solicitada'].includes(item.status)) throw new HttpError(409, 'Esta tutoría ya no puede cancelarse.');
      auditAction = 'cancelada';
      auditDetails = { por: cancelledBy };
      // Regla de anticipación mínima (RF-08): mentor y mentorado deben cancelar con al menos
      // CANCELLATION_MIN_HOURS de anticipación. El administrador puede saltársela con
      // force: true (queda registrado en la bitácora).
      if (!canCancelAppointment(item.start_at, new Date(), env.cancellationMinHours)) {
        if (cancelledBy !== 'admin') {
          throw new HttpError(
            409,
            `Solo se puede cancelar con al menos ${env.cancellationMinHours} horas de anticipación. Si es urgente, contacta a administración.`,
            'CANCELACION_TARDIA',
          );
        }
        if (req.body?.force !== true) {
          throw new HttpError(
            409,
            `Faltan menos de ${env.cancellationMinHours} horas para la tutoría. Confirma que quieres forzar la cancelación.`,
            'CANCELACION_TARDIA',
          );
        }
        auditDetails = { por: 'admin', forzada: true, horas_restantes: Number(hoursUntil(item.start_at).toFixed(2)), minimo_horas: env.cancellationMinHours };
      }
    } else {
      throw new HttpError(400, 'Transición de estado no permitida.');
    }
    const notes = req.body?.notes === undefined ? item.notes : String(req.body.notes).slice(0, 5000);
    const updated = await client.query(
      'UPDATE appointments SET status = $1, notes = $2, updated_at = NOW() WHERE id = $3 RETURNING *',
      [nextStatus, notes, item.id],
    );
    appointment = updated.rows[0];
    // Cancela el mentorado: la tutoría vuelve a estar disponible. Cancela el mentor o
    // administración: la tutoría se retira. Si el mentor rechaza, la tutoría también queda libre.
    if (nextStatus === 'cancelada' && item.offering_id && !cancellationFreesOffering(cancelledBy)) {
      await client.query("UPDATE tutoring_offerings SET status = 'cancelada', updated_at = NOW() WHERE id = $1", [item.offering_id]);
    }
    if (auditAction) {
      await client.query(
        `INSERT INTO tutoring_assignment_audit (appointment_id, offering_id, actor_id, mentee_id, action, details)
         VALUES ($1,$2,$3,$4,$5,$6::jsonb)`,
        [item.id, item.offering_id, req.user.id, item.mentee_id, auditAction, JSON.stringify(auditDetails)],
      );
    }
    await client.query('COMMIT');
  } catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
  const recipients = [...new Set([appointment.mentor_id, appointment.mentee_id].filter((id) => id !== req.user.id))];
  const actorLabel = req.user.role === 'admin' ? 'Administración' : req.user.full_name;
  await Promise.all(recipients.map((id) => notifyUser(
    id, `tutoria_${nextStatus}`, statusChangeMessage(nextStatus, appointment.topic, actorLabel),
    'appointment', appointment.id, 'Actualización de tu tutoría en MentorHub',
  )));
  res.json({ appointment });
});

async function validateForLegacyConfirmation(client, item) {
  // Conservamos el historial anterior sin convertirlo automáticamente.
  await requireAvailability(client, item.mentor_id, item.start_at, item.end_at);
  await requireNoMentorConflict(client, item.mentor_id, item.start_at, item.end_at, null, item.id);
  await requireNoMenteeConflict(client, item.mentee_id, item.start_at, item.end_at, item.id);
}

export const rescheduleAppointment = asyncHandler(async (req, res) => {
  if (req.user.role === 'mentorado') {
    throw new HttpError(403, 'Para cambiar de horario cancela tu tutoría y reserva otra disponible.');
  }
  const startAt = req.body?.start_at;
  const endAt = req.body?.end_at;
  validateSessionTimes(startAt, endAt);
  const client = await pool.connect();
  let appointment;
  try {
    await client.query('BEGIN');
    const initial = await client.query('SELECT * FROM appointments WHERE id = $1', [req.params.id]);
    if (!initial.rows[0]) throw new HttpError(404, 'Tutoría no encontrada.');
    const origin = initial.rows[0];
    if (!canRescheduleAppointment(req.user, origin)) throw new HttpError(403, 'Solo el mentor de la tutoría o administración pueden reprogramarla.');
    for (const userId of [origin.mentor_id, origin.mentee_id].sort()) {
      await client.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [userId]);
    }
    const locked = await client.query('SELECT * FROM appointments WHERE id = $1 FOR UPDATE', [req.params.id]);
    const item = locked.rows[0];
    if (!['solicitada', 'confirmada'].includes(item.status)) throw new HttpError(409, 'Esta tutoría ya no puede reprogramarse.');
    if (new Date(item.start_at) <= new Date()) throw new HttpError(409, 'No se pueden reprogramar tutorías que ya comenzaron.');
    // El mentor también respeta la anticipación mínima; administración puede reprogramar siempre.
    if (req.user.role === 'mentor' && !canCancelAppointment(item.start_at, new Date(), env.cancellationMinHours)) {
      throw new HttpError(409, `Solo puedes reprogramar con al menos ${env.cancellationMinHours} horas de anticipación. Si es urgente, contacta a administración.`, 'REPROGRAMACION_TARDIA');
    }
    await requireAvailability(client, item.mentor_id, startAt, endAt);
    await requireNoMentorConflict(client, item.mentor_id, startAt, endAt, item.offering_id, item.id);
    await requireNoMenteeConflict(client, item.mentee_id, startAt, endAt, item.id);
    if (item.offering_id) {
      await client.query(
        'UPDATE tutoring_offerings SET start_at = $1, end_at = $2, updated_at = NOW() WHERE id = $3',
        [startAt, endAt, item.offering_id],
      );
    }
    const result = await client.query(
      `UPDATE appointments SET start_at = $1, end_at = $2, reminder_sent = FALSE,
        updated_at = NOW() WHERE id = $3 RETURNING *`,
      [startAt, endAt, item.id],
    );
    appointment = result.rows[0];
    await client.query(
      `INSERT INTO tutoring_assignment_audit (appointment_id, offering_id, actor_id, mentee_id, action,
        details) VALUES ($1,$2,$3,$4,'reprogramada',$5::jsonb)`,
      [item.id, item.offering_id, req.user.id, item.mentee_id, JSON.stringify({ por: req.user.role, old_start: item.start_at, old_end: item.end_at, new_start: startAt, new_end: endAt })],
    );
    await client.query('COMMIT');
  } catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
  const rescheduledBy = req.user.role === 'admin' ? 'Administración' : req.user.full_name;
  await Promise.all([appointment.mentor_id, appointment.mentee_id].filter((id) => id !== req.user.id).map((id) => notifyUser(
    id, 'tutoria_reprogramada', `${rescheduledBy} modificó el horario de "${appointment.topic}".`,
    'appointment', appointment.id, 'Tu tutoría fue reprogramada',
  )));
  res.json({ appointment });
});

export const updateAppointmentNotes = asyncHandler(async (req, res) => {
  const { rows } = await pool.query('SELECT * FROM appointments WHERE id = $1', [req.params.id]);
  const appointment = rows[0];
  if (!appointment) throw new HttpError(404, 'Tutoría no encontrada.');
  if (req.user.role !== 'mentor' || appointment.mentor_id !== req.user.id) {
    throw new HttpError(403, 'Solo el mentor de esta tutoría puede registrar notas.');
  }
  if (!['confirmada', 'realizada'].includes(appointment.status)) throw new HttpError(409, 'Esta tutoría no admite notas todavía.');
  const notes = String(req.body?.notes ?? '').trim().slice(0, 5000);
  const result = await pool.query(
    'UPDATE appointments SET notes = $1, updated_at = NOW() WHERE id = $2 RETURNING notes',
    [notes, req.params.id],
  );
  res.json({ notes: result.rows[0].notes });
});
