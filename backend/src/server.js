import app from './app.js';
import { env } from './config/env.js';
import { pool } from './db/pool.js';
import { startReminderJobs } from './services/reminders.js';
import { validateJwtSecret } from './utils/secrets.js';

// La clave de firma de los tokens es obligatoria en todos los entornos (también en desarrollo).
const secretProblem = validateJwtSecret(env.jwtSecret);
if (secretProblem) {
  console.error(`No fue posible iniciar la API: ${secretProblem}`);
  process.exit(1);
}

try {
  await pool.query('SELECT 1');
  const server = app.listen(env.port, () => console.log(`MentorHub API escuchando en el puerto ${env.port}`));
  startReminderJobs();

  const shutdown = async () => {
    server.close(async () => {
      await pool.end();
      process.exit(0);
    });
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
} catch (error) {
  console.error('No fue posible iniciar la API:', error.message);
  process.exit(1);
}
