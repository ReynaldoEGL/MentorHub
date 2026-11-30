import { pool } from '../db/pool.js';
import { HttpError } from '../utils/httpError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { buildPagination, parsePagination } from '../utils/pagination.js';

export const listNotifications = asyncHandler(async (req, res) => {
  const { page, limit, offset } = parsePagination(req.query, { defaultLimit: 20, maxLimit: 50 });
  const [list, counts] = await Promise.all([
    pool.query(
      `SELECT id, type, message, resource_type, resource_id, is_read, created_at
       FROM notifications WHERE user_id = $1 ORDER BY created_at DESC, id LIMIT ${limit} OFFSET ${offset}`,
      [req.user.id],
    ),
    // `unread` cuenta todas las no leídas, no solo las de la página actual.
    pool.query(
      'SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE NOT is_read)::int AS unread FROM notifications WHERE user_id = $1',
      [req.user.id],
    ),
  ]);
  res.json({
    notifications: list.rows,
    unread: counts.rows[0].unread,
    pagination: buildPagination(counts.rows[0].total, page, limit),
  });
});

export const markNotificationRead = asyncHandler(async (req, res) => {
  const { rows } = await pool.query(
    'UPDATE notifications SET is_read = TRUE WHERE id = $1 AND user_id = $2 RETURNING id, is_read',
    [req.params.id, req.user.id],
  );
  if (!rows[0]) throw new HttpError(404, 'Notificación no encontrada.');
  res.json({ notification: rows[0] });
});

export const markAllNotificationsRead = asyncHandler(async (req, res) => {
  await pool.query('UPDATE notifications SET is_read = TRUE WHERE user_id = $1 AND is_read = FALSE', [req.user.id]);
  res.json({ message: 'Notificaciones marcadas como leídas.' });
});
