import { pool } from '../db/pool.js';
import { HttpError } from '../utils/httpError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { notifyUser } from '../services/notifications.js';
import { lockActiveRole } from '../utils/lockUser.js';
import { canViewAppointment } from '../utils/accessRules.js';
import { keepUploadedFile, storedFilePath } from '../middleware/upload.js';
import { buildPagination, parsePagination } from '../utils/pagination.js';
import { env } from '../config/env.js';
import { access, unlink } from 'node:fs/promises';
import { join } from 'node:path';

async function getAppointmentForUser(appointmentId, user) {
  const { rows } = await pool.query('SELECT * FROM appointments WHERE id = $1', [appointmentId]);
  const appointment = rows[0];
  if (!appointment) throw new HttpError(404, 'Mentoría no encontrada.');
  if (!canViewAppointment(user, appointment)) {
    throw new HttpError(403, 'No tienes acceso a los archivos de esta mentoría.');
  }
  return appointment;
}

// Serializa la creación de archivos/solicitudes con cancelaciones y cambios de rol.
async function withActiveAppointment(req, action) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await lockActiveRole(client, req.user.id, req.user.role);
    const { rows } = await client.query('SELECT * FROM appointments WHERE id = $1 FOR UPDATE', [req.params.id]);
    const appointment = rows[0];
    if (!appointment) throw new HttpError(404, 'Mentoría no encontrada.');
    const participant = (req.user.role === 'mentor' && appointment.mentor_id === req.user.id) ||
      (req.user.role === 'mentorado' && appointment.mentee_id === req.user.id);
    if (!participant) throw new HttpError(403, 'Solo los participantes de la tutoría pueden realizar esta acción.');
    if (!['confirmada','realizada'].includes(appointment.status)) throw new HttpError(409, 'La tutoría debe estar confirmada o realizada.');
    const value = await action(client, appointment);
    await client.query('COMMIT');
    return { appointment, value };
  } catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
}

function fileMetadata(file) {
  if (!file) throw new HttpError(400, 'Selecciona un archivo para continuar.');
  return {
    originalName: file.originalname.slice(0, 255),
    storedName: file.filename,
    mimeType: file.mimetype,
    sizeBytes: file.size,
    // Ruta relativa a la carpeta de trabajo; las descargas usan storedName (ver storedFilePath).
    filePath: join(env.uploadDir, file.filename),
  };
}

// Envía el archivo guardado. Si ya no está en el servidor (por ejemplo, el disco de la
// plataforma es efímero) responde 404 con un mensaje claro en lugar de un error técnico.
async function sendStoredFile(res, item) {
  const path = storedFilePath(item.stored_name);
  try { await access(path); } catch { throw new HttpError(404, 'El archivo ya no está disponible en el servidor.'); }
  res.download(path, item.original_name);
}

export const createEvidence = asyncHandler(async (req, res) => {
  if (!['mentor', 'mentorado'].includes(req.user.role)) throw new HttpError(403, 'Solo mentor y mentorado pueden agregar evidencias.');
  const file = fileMetadata(req.file);
  const description = String(req.body.description || '').trim().slice(0, 1000);
  const { appointment, value: { rows } } = await withActiveAppointment(req, (client, appointment) => client.query(
    `INSERT INTO evidences (appointment_id, uploaded_by, description, original_name, stored_name, mime_type, size_bytes, file_path)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING id, appointment_id, uploaded_by, description, original_name, mime_type, size_bytes, review_status, created_at`,
    [appointment.id, req.user.id, description, file.originalName, file.storedName, file.mimeType, file.sizeBytes, file.filePath],
  ));
  keepUploadedFile(req);
  const recipient = req.user.id === appointment.mentor_id ? appointment.mentee_id : appointment.mentor_id;
  await notifyUser(recipient, 'evidencia_cargada', `${req.user.full_name} agregó una evidencia a la mentoría "${appointment.topic}".`, 'appointment', appointment.id, 'Nueva evidencia en MentorHub');
  res.status(201).json({ evidence: rows[0] });
});

export const listEvidence = asyncHandler(async (req, res) => {
  await getAppointmentForUser(req.params.id, req.user);
  const { rows } = await pool.query(
    `SELECT e.id, e.appointment_id, e.uploaded_by, e.description, e.original_name, e.mime_type,
            e.size_bytes, e.review_status, e.review_comment, e.reviewed_at, e.created_at, u.full_name AS uploaded_by_name
     FROM evidences e JOIN users u ON u.id = e.uploaded_by
     WHERE e.appointment_id = $1 ORDER BY e.created_at DESC`,
    [req.params.id],
  );
  res.json({ evidences: rows });
});

export const reviewEvidence = asyncHandler(async (req, res) => {
  const status = String(req.body.status || '');
  if (!['aprobada', 'correccion'].includes(status)) throw new HttpError(400, 'La revisión debe ser aprobada o requerir corrección.');
  const { rows } = await pool.query(
    `SELECT e.*, a.mentor_id, a.mentee_id, a.topic FROM evidences e
     JOIN appointments a ON a.id = e.appointment_id WHERE e.id = $1`,
    [req.params.id],
  );
  const evidence = rows[0];
  if (!evidence) throw new HttpError(404, 'Evidencia no encontrada.');
  if (req.user.role !== 'mentor' || req.user.id !== evidence.mentor_id) throw new HttpError(403, 'Solo el mentor de la cita puede revisar la evidencia.');
  if (evidence.uploaded_by === req.user.id) throw new HttpError(400, 'No puedes revisar tu propia evidencia.');
  const comment = String(req.body.comment || '').trim().slice(0, 1000);
  const result = await pool.query(
    `UPDATE evidences SET review_status = $1, review_comment = $2, reviewed_at = NOW()
     WHERE id = $3 AND review_status = 'pendiente' RETURNING id, review_status, review_comment, reviewed_at`,
    [status, comment, req.params.id],
  );
  if (!result.rowCount) throw new HttpError(409, 'La evidencia ya fue revisada.');
  await notifyUser(evidence.uploaded_by, 'evidencia_revisada', `Tu evidencia de "${evidence.topic}" fue ${status === 'aprobada' ? 'aprobada' : 'marcada para corrección'}. ${comment}`, 'appointment', evidence.appointment_id, 'Evidencia revisada');
  res.json({ evidence: result.rows[0] });
});

export const downloadEvidence = asyncHandler(async (req, res) => {
  const { rows } = await pool.query(
    `SELECT e.*, a.mentor_id, a.mentee_id FROM evidences e
     JOIN appointments a ON a.id = e.appointment_id WHERE e.id = $1`,
    [req.params.id],
  );
  const item = rows[0];
  if (!item) throw new HttpError(404, 'Archivo no encontrado.');
  if (!canViewAppointment(req.user, item)) throw new HttpError(403, 'No tienes permiso para descargar este archivo.');
  await sendStoredFile(res, item);
});

export const createDocumentRequest = asyncHandler(async (req, res) => {
  if (!['mentor', 'mentorado'].includes(req.user.role)) throw new HttpError(403, 'Solo mentor y mentorado pueden solicitar documentos.');
  const title = String(req.body.title || '').trim();
  const description = String(req.body.description || '').trim().slice(0, 1500);
  const dueAt = req.body.due_at;
  if (title.length < 3 || title.length > 180 || !dueAt || new Date(dueAt) <= new Date()) throw new HttpError(400, 'Indica un título y una fecha límite futura.');
  const { value: { rows } } = await withActiveAppointment(req, (client, appointment) => client.query(
    `INSERT INTO document_requests (appointment_id, requester_id, recipient_id, title, description, due_at)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
    [appointment.id, req.user.id, req.user.id === appointment.mentor_id ? appointment.mentee_id : appointment.mentor_id, title, description, dueAt],
  ));
  await notifyUser(rows[0].recipient_id, 'documento_solicitado', `${req.user.full_name} te solicitó el documento "${title}". Fecha límite: ${new Date(dueAt).toLocaleString('es-MX', { timeZone: env.timezone })}.`, 'document_request', rows[0].id, 'Te solicitaron un documento');
  res.status(201).json({ request: rows[0] });
});

export const listDocumentRequests = asyncHandler(async (req, res) => {
  const { page, limit, offset } = parsePagination(req.query, { defaultLimit: 12, maxLimit: 50 });
  const params = [];
  const conditions = [];
  if (req.user.role !== 'admin') {
    params.push(req.user.id);
    conditions.push('(dr.requester_id = $1 OR dr.recipient_id = $1)');
  }
  if (req.query.appointment_id) {
    const appointmentId = String(req.query.appointment_id);
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(appointmentId)) throw new HttpError(400, 'Identificador no válido.');
    await getAppointmentForUser(appointmentId, req.user);
    params.push(appointmentId);
    conditions.push(`dr.appointment_id = $${params.length}`);
  }
  const where = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';
  const total = await pool.query(`SELECT COUNT(*)::int AS total FROM document_requests dr ${where}`, params);
  const { rows } = await pool.query(
    `SELECT dr.*, a.topic, requester.full_name AS requester_name, recipient.full_name AS recipient_name,
       dd.id AS delivery_id, dd.version_id AS delivery_version, dd.original_name AS delivery_name, dd.mime_type AS delivery_mime,
       dd.delivery_comment, dd.review_comment
     FROM document_requests dr
     JOIN appointments a ON a.id = dr.appointment_id
     JOIN users requester ON requester.id = dr.requester_id
     JOIN users recipient ON recipient.id = dr.recipient_id
     LEFT JOIN document_deliveries dd ON dd.request_id = dr.id
     ${where} ORDER BY dr.due_at ASC, dr.id LIMIT ${limit} OFFSET ${offset}`,
    params,
  );
  res.json({ requests: rows, pagination: buildPagination(total.rows[0].total, page, limit) });
});

export const deliverDocument = asyncHandler(async (req, res) => {
  const file = fileMetadata(req.file);
  const comment = String(req.body?.comment || '').trim().slice(0, 1000);
  const client = await pool.connect();
  let delivery;
  let request;
  let previousStoredName;
  try {
    await client.query('BEGIN');
    await lockActiveRole(client, req.user.id, req.user.role);
    const { rows } = await client.query('SELECT * FROM document_requests WHERE id = $1 FOR UPDATE', [req.params.id]);
    request = rows[0];
    if (!request) throw new HttpError(404, 'Solicitud de documento no encontrada.');
    if (request.recipient_id !== req.user.id) throw new HttpError(403, 'Solo la persona destinataria puede entregar este documento.');
    if (!['pendiente','rechazado','vencido'].includes(request.status)) throw new HttpError(409, 'Esta solicitud no admite otra entrega.');
    const previous = await client.query('SELECT stored_name FROM document_deliveries WHERE request_id = $1 FOR UPDATE', [request.id]);
    previousStoredName = previous.rows[0]?.stored_name;
    const result = await client.query(
      `INSERT INTO document_deliveries (request_id, uploaded_by, original_name, stored_name, mime_type, size_bytes, file_path, delivery_comment)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       ON CONFLICT (request_id) DO UPDATE SET uploaded_by = EXCLUDED.uploaded_by,
         original_name = EXCLUDED.original_name, stored_name = EXCLUDED.stored_name,
         mime_type = EXCLUDED.mime_type, size_bytes = EXCLUDED.size_bytes,
         file_path = EXCLUDED.file_path, delivery_comment = EXCLUDED.delivery_comment,
         review_comment = NULL, created_at = NOW(), version_id = gen_random_uuid()
       RETURNING id, version_id`,
      [request.id, req.user.id, file.originalName, file.storedName, file.mimeType, file.sizeBytes, file.filePath, comment],
    );
    delivery = result.rows[0];
    await client.query("UPDATE document_requests SET status = 'entregado' WHERE id = $1", [request.id]);
    await client.query('COMMIT');
  } catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
  keepUploadedFile(req);
  if (previousStoredName && previousStoredName !== file.storedName) await unlink(storedFilePath(previousStoredName)).catch(() => {});
  await notifyUser(request.requester_id, 'documento_entregado', `${req.user.full_name} entregó el documento solicitado: "${request.title}".`, 'document_request', request.id, 'Documento entregado');
  res.status(201).json({ delivery, message: 'Documento entregado.' });
});

export const reviewDocument = asyncHandler(async (req, res) => {
  const { status, comment, delivery_version: version } = req.body;
  const client = await pool.connect();
  let request;
  try {
    await client.query('BEGIN');
    await lockActiveRole(client, req.user.id, req.user.role);
    const { rows } = await client.query('SELECT * FROM document_requests WHERE id = $1 FOR UPDATE', [req.params.id]);
    request = rows[0];
    if (!request) throw new HttpError(404, 'Solicitud de documento no encontrada.');
    if (request.requester_id !== req.user.id) throw new HttpError(403, 'Solo quien solicitó el documento puede revisarlo.');
    if (request.status !== 'entregado') throw new HttpError(409, 'El documento no está pendiente de revisión.');
    const delivery = await client.query('SELECT id, version_id FROM document_deliveries WHERE request_id = $1 FOR UPDATE', [request.id]);
    if (!delivery.rows[0] || delivery.rows[0].version_id !== version) throw new HttpError(409, 'La entrega cambió. Actualiza el listado y revisa la nueva versión.');
    await client.query('UPDATE document_requests SET status = $1 WHERE id = $2', [status, request.id]);
    await client.query('UPDATE document_deliveries SET review_comment = $1 WHERE id = $2', [comment, delivery.rows[0].id]);
    await client.query('COMMIT');
  } catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
  await notifyUser(request.recipient_id, 'documento_revisado', `El documento "${request.title}" fue ${status === 'aceptado' ? 'aceptado' : 'rechazado'}. ${comment}`, 'document_request', request.id, 'Documento revisado');
  res.json({ message: `Documento ${status}.`, status });
});

export const downloadDocument = asyncHandler(async (req, res) => {
  const { rows } = await pool.query(
    `SELECT dd.*, dr.requester_id, dr.recipient_id
     FROM document_deliveries dd JOIN document_requests dr ON dr.id = dd.request_id
     WHERE dd.id = $1`,
    [req.params.id],
  );
  const item = rows[0];
  if (!item) throw new HttpError(404, 'Archivo no encontrado.');
  if (req.user.role !== 'admin' && ![item.requester_id, item.recipient_id].includes(req.user.id)) throw new HttpError(403, 'No tienes permiso para descargar este archivo.');
  await sendStoredFile(res, item);
});
