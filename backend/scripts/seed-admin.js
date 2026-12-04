import bcrypt from 'bcryptjs';
import { pool } from '../src/db/pool.js';

const [fullName, emailRaw, password] = process.argv.slice(2);
const email = String(emailRaw || '').trim().toLowerCase();
if (!fullName || fullName.length > 140 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 180 || !password || password.length < 8 || Buffer.byteLength(password, 'utf8') > 72) {
  console.error('Uso: npm run seed:admin -- "Nombre Administrador" admin@dominio.com "ContraseñaSegura"');
  process.exit(1);
}
try {
  const passwordHash = await bcrypt.hash(password, 12);
  const { rows } = await pool.query(
    `INSERT INTO users (full_name, email, password_hash, role)
     VALUES ($1, $2, $3, 'admin')
     ON CONFLICT (email) DO NOTHING
     RETURNING id, full_name, email, role`,
    [fullName, email, passwordHash],
  );
  if (!rows[0]) throw new Error('Ya existe una cuenta con ese correo. No se modificó ni se promovió.');
  console.log('Administrador listo:', rows[0]);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
