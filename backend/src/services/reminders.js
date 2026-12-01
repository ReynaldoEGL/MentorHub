import cron from 'node-cron';
import { pool } from '../db/pool.js';
import { env } from '../config/env.js';
import { notifyUser } from './notifications.js';

// Un recordatorio se envía una sola vez (banderas reminder_sent / due_reminder_sent) cuando
// faltan 24 horas o menos. La consulta NO usa una ventana estrecha alrededor de las 24 h:
// si el servicio estaba dormido (plan gratuito de Render) o el proceso estuvo caído, el
// recordatorio se envía en cuanto vuelve a correr, siempre que el evento no haya pasado.
export async function processReminders() {
  const appointments = await pool.query(
    `UPDATE appointments SET reminder_sent = TRUE
     WHERE reminder_sent = FALSE AND status = 'confirmada'
       AND start_at > NOW() AND start_at <= NOW() + INTERVAL '24 hours'
     RETURNING id, mentor_id, mentee_id, topic, start_at`,
  );
  for (const appointment of appointments.rows) {
    const message = `Recordatorio: tienes una mentoría próxima de "${appointment.topic}". Fecha: ${new Date(appointment.start_at).toLocaleString('es-MX', { timeZone: env.timezone })}.`;
    await Promise.all([
      notifyUser(appointment.mentor_id, 'recordatorio_cita', message, 'appointment', appointment.id, 'Recordatorio de mentoría'),
      notifyUser(appointment.mentee_id, 'recordatorio_cita', message, 'appointment', appointment.id, 'Recordatorio de mentoría'),
    ]);
  }

  const documents = await pool.query(
    `UPDATE document_requests SET due_reminder_sent = TRUE
     WHERE due_reminder_sent = FALSE AND status IN ('pendiente', 'rechazado')
       AND due_at > NOW() AND due_at <= NOW() + INTERVAL '24 hours'
     RETURNING id, recipient_id, title, due_at`,
  );
  for (const request of documents.rows) {
    const message = `Recordatorio: el documento "${request.title}" vence pronto (${new Date(request.due_at).toLocaleString('es-MX', { timeZone: env.timezone })}).`;
    await notifyUser(request.recipient_id, 'recordatorio_documento', message, 'document_request', request.id, 'Documento próximo a vencer');
  }

  await pool.query(
    `UPDATE document_requests SET status = 'vencido'
     WHERE status IN ('pendiente', 'rechazado') AND due_at < NOW()`,
  );
}

export function startReminderJobs() {
  // Al arrancar se ejecuta una vez para recuperar recordatorios que se hayan perdido mientras
  // el servicio estaba apagado o dormido.
  processReminders().catch((error) => console.error('Error al procesar recordatorios:', error));
  cron.schedule('*/15 * * * *', () => {
    processReminders().catch((error) => console.error('Error al procesar recordatorios:', error));
  }, { timezone: env.timezone });
}

