import cron from 'node-cron';
import { pool } from '../db/pool.js';
import { env } from '../config/env.js';
import { sendEmail } from './email.js';
import { buildEmailText } from './notifications.js';

// Las banderas y los avisos de la aplicación se confirman juntos.
// SMTP es un canal adicional de mejor esfuerzo, sin garantías de entrega.
export async function processReminders() {
  const client = await pool.connect();
  const outgoing = [];
  try {
    await client.query('BEGIN');
    const appointments = await client.query(
      `UPDATE appointments SET reminder_sent = TRUE
       WHERE reminder_sent = FALSE AND status = 'confirmada'
       AND start_at > NOW() AND start_at <= NOW() + INTERVAL '24 hours'
       RETURNING id, mentor_id, mentee_id, topic, start_at`);
    for (const item of appointments.rows) {
      const message = `Recordatorio: tienes una mentoría próxima de "${item.topic}". Fecha: ${new Date(item.start_at).toLocaleString('es-MX', { timeZone: env.timezone })}.`;
      for (const id of [item.mentor_id, item.mentee_id]) {
        await client.query("INSERT INTO notifications(user_id,type,message,resource_type,resource_id) VALUES($1,'recordatorio_cita',$2,'appointment',$3)", [id,message,item.id]);
        outgoing.push({ id, message, type:'appointment', resource:item.id, subject:'Recordatorio de mentoría' });
      }
    }
    const documents = await client.query(
      `UPDATE document_requests SET due_reminder_sent = TRUE
       WHERE due_reminder_sent = FALSE AND status IN ('pendiente','rechazado')
       AND due_at > NOW() AND due_at <= NOW() + INTERVAL '24 hours'
       RETURNING id, recipient_id, title, due_at`);
    for (const item of documents.rows) {
      const message = `Recordatorio: el documento "${item.title}" vence pronto (${new Date(item.due_at).toLocaleString('es-MX', { timeZone: env.timezone })}).`;
      await client.query("INSERT INTO notifications(user_id,type,message,resource_type,resource_id) VALUES($1,'recordatorio_documento',$2,'document_request',$3)", [item.recipient_id,message,item.id]);
      outgoing.push({ id:item.recipient_id, message, type:'document_request', resource:item.id, subject:'Documento próximo a vencer' });
    }
    await client.query("UPDATE document_requests SET status = 'vencido' WHERE status IN ('pendiente','rechazado') AND due_at < NOW()");
    await client.query('COMMIT');
  } catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
  for (const item of outgoing) {
    try {
      const result = await pool.query('SELECT email FROM users WHERE id = $1 AND is_active', [item.id]);
      if (result.rows[0]) void sendEmail({ to:result.rows[0].email, subject:item.subject,
        text:buildEmailText(item.message,item.type,item.resource,env.frontendUrls[0]) });
    } catch (error) { console.error('No se pudo preparar el correo de recordatorio:', error.message); }
  }
}
export function startReminderJobs() {
  const run = () => processReminders().catch(error => console.error('Error al procesar recordatorios:', error));
  void run();
  cron.schedule('*/15 * * * *', run, { timezone: env.timezone, noOverlap: true });
}
