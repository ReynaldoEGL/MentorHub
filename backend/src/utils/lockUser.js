import { HttpError } from './httpError.js';

export async function lockActiveRole(client, userId, role) {
  const { rows } = await client.query('SELECT id, role, is_active FROM users WHERE id = $1 FOR UPDATE', [userId]);
  const user = rows[0];
  if (!user?.is_active || user.role !== role) throw new HttpError(403, 'Tu cuenta o rol cambió. Actualiza la sesión.');
  return user;
}
