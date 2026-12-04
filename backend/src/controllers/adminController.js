import { pool } from '../db/pool.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { buildAppointmentFilters } from '../utils/appointmentFilters.js';
import { env } from '../config/env.js';

export const getStatistics = asyncHandler(async (req, res) => {
  const [users, appointments, documents, mentors, openOfferings, byMentor] = await Promise.all([
    pool.query(`SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE is_active)::int AS active FROM users`),
    pool.query(`SELECT COUNT(*)::int AS total,
      COUNT(*) FILTER (WHERE status = 'solicitada')::int AS pending,
      COUNT(*) FILTER (WHERE status = 'confirmada')::int AS confirmed,
      COUNT(*) FILTER (WHERE status = 'realizada')::int AS completed,
      COUNT(*) FILTER (WHERE status = 'rechazada')::int AS rejected,
      COUNT(*) FILTER (WHERE status = 'cancelada')::int AS cancelled
      FROM appointments`),
    // Un documento está "pendiente" solo mientras no se ha entregado; cada estado se cuenta por separado.
    pool.query(`SELECT
      COUNT(*) FILTER (WHERE status = 'pendiente')::int AS pending,
      COUNT(*) FILTER (WHERE status = 'entregado')::int AS to_review,
      COUNT(*) FILTER (WHERE status = 'rechazado')::int AS rejected,
      COUNT(*) FILTER (WHERE status = 'vencido')::int AS overdue,
      COUNT(*) FILTER (WHERE status = 'aceptado')::int AS accepted
      FROM document_requests`),
    pool.query(`SELECT COUNT(*)::int AS total FROM users WHERE role = 'mentor' AND is_active = TRUE`),
    // Tutorías publicadas, futuras y todavía sin tutorado asignado.
    pool.query(`SELECT COUNT(*)::int AS total FROM tutoring_offerings o JOIN users u ON u.id = o.mentor_id
      WHERE u.role = 'mentor' AND u.is_active AND o.status = 'abierta' AND o.start_at > NOW()
        AND NOT EXISTS (SELECT 1 FROM appointments a WHERE a.offering_id = o.id
          AND a.status IN ('solicitada', 'confirmada', 'realizada'))`),
    pool.query(`SELECT u.id AS mentor_id, u.full_name AS mentor_name,
      COUNT(a.id)::int AS total,
      COUNT(a.id) FILTER (WHERE a.status = 'confirmada')::int AS confirmed,
      COUNT(a.id) FILTER (WHERE a.status = 'realizada')::int AS completed,
      COUNT(a.id) FILTER (WHERE a.status = 'cancelada')::int AS cancelled
      FROM users u LEFT JOIN appointments a ON a.mentor_id = u.id
      WHERE u.role = 'mentor' AND u.is_active = TRUE
      GROUP BY u.id, u.full_name
      ORDER BY total DESC, u.full_name
      LIMIT 100`),
  ]);
  res.json({ stats: {
    total_users: users.rows[0].total,
    active_users: users.rows[0].active,
    total_appointments: appointments.rows[0].total,
    pending_appointments: appointments.rows[0].pending,
    confirmed_appointments: appointments.rows[0].confirmed,
    completed_appointments: appointments.rows[0].completed,
    cancelled_appointments: appointments.rows[0].cancelled,
    rejected_appointments: appointments.rows[0].rejected,
    open_offerings: openOfferings.rows[0].total,
    pending_documents: documents.rows[0].pending,
    documents_to_review: documents.rows[0].to_review,
    rejected_documents: documents.rows[0].rejected,
    overdue_documents: documents.rows[0].overdue,
    accepted_documents: documents.rows[0].accepted,
    active_mentors: mentors.rows[0].total,
    appointments_by_mentor: byMentor.rows,
  } });
});

function csvCell(value) {
  const text = value == null ? '' : String(value);
  const safe = /^(?:[\s\uFEFF]*[=+@\-]|[\t\r\n])/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

// Respeta los mismos filtros que el historial: ?estado ?desde ?hasta ?persona ?proximas.
export const exportAppointmentsCsv = asyncHandler(async (req, res) => {
  const params = [];
  const conditions = buildAppointmentFilters(req.query, { role: 'admin', timezone: env.timezone, params });
  const { rows } = await pool.query(
    `SELECT a.id, a.topic, mentor.full_name AS mentor, mentee.full_name AS mentorado,
       a.start_at, a.end_at, a.modality, a.status, a.created_at
     FROM appointments a JOIN users mentor ON mentor.id = a.mentor_id
     JOIN users mentee ON mentee.id = a.mentee_id
     ${conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''} ORDER BY a.start_at DESC, a.id`,
    params,
  );
  const columns = ['id', 'tema', 'mentor', 'mentorado', 'inicio', 'fin', 'modalidad', 'estado', 'creada'];
  const lines = [columns.map(csvCell).join(',')];
  for (const item of rows) {
    lines.push([
      item.id, item.topic, item.mentor, item.mentorado, item.start_at?.toISOString(),
      item.end_at?.toISOString(), item.modality, item.status, item.created_at?.toISOString(),
    ].map(csvCell).join(','));
  }
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="mentorhub-mentorias.csv"');
  res.send(`\uFEFF${lines.join('\r\n')}`);
});
