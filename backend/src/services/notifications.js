import { pool } from '../db/pool.js';
import { env } from '../config/env.js';
import { sendEmail } from './email.js';

// Texto del correo: el mensaje del aviso más un enlace a la sección correspondiente.
export function buildEmailText(message, resourceType, resourceId, baseUrl) {
  let path = null;
  if (resourceType === 'appointment' && resourceId) path = `/app/citas/${resourceId}`;
  else if (resourceType === 'document_request') path = '/app/documentos';
  if (!path || !baseUrl) return message;
  return `${message}\n\nAbrir en MentorHub: ${baseUrl}${path}`;
}

// Fábrica con dependencias inyectadas para poder probar el comportamiento sin base de datos.
//
// Reglas:
//  - El aviso dentro de la aplicación se guarda de inmediato.
//  - El correo se envía en segundo plano: nunca se espera, así un servidor SMTP lento
//    no retrasa la respuesta de la API.
//  - notifyUser nunca lanza errores. Las notificaciones se envían después de confirmar
//    la operación principal (COMMIT); si fallaran, el usuario vería un error aunque la
//    acción ya se haya guardado.
export function createNotifier({ query, send, baseUrl, logger = console }) {
  return async function notifyUser(userId, type, message, resourceType = null, resourceId = null, emailSubject = null) {
    let notification = null;
    try {
      const { rows } = await query(
        `INSERT INTO notifications (user_id, type, message, resource_type, resource_id)
         VALUES ($1, $2, $3, $4, $5) RETURNING id`,
        [userId, type, message, resourceType, resourceId],
      );
      notification = rows[0] ?? null;
    } catch (error) {
      logger.error('No se pudo guardar la notificación:', error.message);
    }
    if (emailSubject) {
      try {
        const { rows } = await query('SELECT email FROM users WHERE id = $1', [userId]);
        const to = rows[0]?.email;
        if (to) {
          Promise.resolve(send({ to, subject: emailSubject, text: buildEmailText(message, resourceType, resourceId, baseUrl) }))
            .catch((error) => logger.error('No se pudo enviar el correo:', error.message));
        }
      } catch (error) {
        logger.error('No se pudo preparar el correo:', error.message);
      }
    }
    return notification;
  };
}

export const notifyUser = createNotifier({
  query: (text, params) => pool.query(text, params),
  send: sendEmail,
  baseUrl: env.frontendUrls[0],
});
