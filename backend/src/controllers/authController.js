import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { randomBytes, createHash } from 'node:crypto';
import { pool } from '../db/pool.js';
import { env } from '../config/env.js';
import { HttpError } from '../utils/httpError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendEmail } from '../services/email.js';

const publicUser = (user) => ({
  id: user.id,
  full_name: user.full_name,
  email: user.email,
  role: user.role,
});

function issueToken(user) {
  return jwt.sign({ role: user.role, sv: user.session_version ?? 0 }, env.jwtSecret, {
    subject: user.id,
    expiresIn: env.jwtExpiresIn,
  });
}

export const register = asyncHandler(async (req, res) => {
  // Los datos ya llegan validados y normalizados por registerSchema.
  const { full_name: fullName, email, password } = req.body;
  const passwordHash = await bcrypt.hash(password, 12);
  try {
    const { rows } = await pool.query(
      `INSERT INTO users (full_name, email, password_hash, role)
       VALUES ($1, $2, $3, 'mentorado')
       RETURNING id, full_name, email, role, session_version`,
      [fullName, email, passwordHash],
    );
    const user = rows[0];
    res.status(201).json({ token: issueToken(user), user: publicUser(user) });
  } catch (error) {
    if (error.code === '23505') throw new HttpError(409, 'Ya existe una cuenta con ese correo.');
    throw error;
  }
});

export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const { rows } = await pool.query(
    'SELECT id, full_name, email, password_hash, role, is_active, session_version FROM users WHERE email = $1',
    [email],
  );
  const user = rows[0];
  if (!user || !user.is_active || !(await bcrypt.compare(password, user.password_hash))) {
    throw new HttpError(401, 'Correo o contraseña incorrectos.');
  }
  res.json({ token: issueToken(user), user: publicUser(user) });
});

export const me = asyncHandler(async (req, res) => {
  res.json({ user: req.user });
});

export const forgotPassword = asyncHandler(async (req, res) => {
  const { email } = req.body;
  const { rows } = await pool.query('SELECT id, email FROM users WHERE email = $1 AND is_active = TRUE', [email]);
  // Respuesta genérica para no revelar si un correo está registrado.
  if (rows[0]) {
    const rawToken = randomBytes(32).toString('hex');
    const tokenHash = createHash('sha256').update(rawToken).digest('hex');
    await pool.query(
      `INSERT INTO password_resets (user_id, token_hash, expires_at)
       VALUES ($1, $2, NOW() + INTERVAL '30 minutes')`,
      [rows[0].id, tokenHash],
    );
    const frontendUrl = env.frontendUrls[0];
    // Sin await: el correo se envía en segundo plano y el tiempo de respuesta no
    // depende de que la cuenta exista (sendEmail nunca lanza errores).
    sendEmail({
      to: rows[0].email,
      subject: 'Recuperación de contraseña - MentorHub',
      text: `Se solicitó restablecer tu contraseña. Abre este enlace dentro de los próximos 30 minutos: ${frontendUrl}/restablecer?token=${rawToken}`,
    });
  }
  res.json({ message: 'Si el correo está registrado, recibirás instrucciones para restablecer tu contraseña.' });
});

export const resetPassword = asyncHandler(async (req, res) => {
  const { token, password } = req.body;
  const tokenHash = createHash('sha256').update(token).digest('hex');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const initial = await client.query('SELECT user_id FROM password_resets WHERE token_hash = $1 AND used_at IS NULL AND expires_at > NOW()', [tokenHash]);
    if (!initial.rows[0]) throw new HttpError(400, 'El enlace de recuperación expiró o ya fue utilizado.');
    const userId = initial.rows[0].user_id;
    const user = await client.query('SELECT is_active FROM users WHERE id = $1 FOR UPDATE', [userId]);
    const valid = await client.query('SELECT id FROM password_resets WHERE token_hash = $1 AND user_id = $2 AND used_at IS NULL AND expires_at > NOW() FOR UPDATE', [tokenHash, userId]);
    if (!user.rows[0]?.is_active || !valid.rows[0]) throw new HttpError(400, 'El enlace de recuperación expiró o ya fue utilizado.');
    const passwordHash = await bcrypt.hash(password, 12);
    await client.query('UPDATE users SET password_hash = $1, session_version = session_version + 1, updated_at = NOW() WHERE id = $2', [passwordHash, userId]);
    await client.query('UPDATE password_resets SET used_at = NOW() WHERE user_id = $1 AND used_at IS NULL', [userId]);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
  res.json({ message: 'La contraseña fue actualizada. Ya puedes iniciar sesión.' });
});
