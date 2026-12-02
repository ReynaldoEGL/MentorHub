import { pool } from '../db/pool.js';
import { HttpError } from '../utils/httpError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { buildPagination, parsePagination } from '../utils/pagination.js';
import { buildMentorFilter } from '../utils/mentorFilters.js';

// Directorio de mentores (administrador y mentorado). Incluye a los mentores que aún no
// llenaron su perfil. Filtros: ?search=texto  ?area=Matemáticas  Paginación: ?page&limit.
export const listMentors = asyncHandler(async (req, res) => {
  const { page, limit, offset } = parsePagination(req.query);
  const { where, params } = buildMentorFilter({ search: req.query.search, area: req.query.area });
  const from = 'FROM users u LEFT JOIN mentor_profiles mp ON mp.user_id = u.id';
  const [list, total] = await Promise.all([
    pool.query(
      `SELECT u.id, u.full_name, COALESCE(mp.areas, '{}') AS areas, COALESCE(mp.description, '') AS description
       ${from} WHERE ${where} ORDER BY u.full_name, u.id LIMIT ${limit} OFFSET ${offset}`,
      params,
    ),
    pool.query(`SELECT COUNT(*)::int AS total ${from} WHERE ${where}`, params),
  ]);
  res.json({ mentors: list.rows, pagination: buildPagination(total.rows[0].total, page, limit) });
});

// Áreas que ofrecen los mentores activos, para llenar el filtro del directorio.
export const listMentorAreas = asyncHandler(async (_req, res) => {
  const { rows } = await pool.query(
    `SELECT DISTINCT item AS area
     FROM users u JOIN mentor_profiles mp ON mp.user_id = u.id, unnest(mp.areas) AS item
     WHERE u.role = 'mentor' AND u.is_active = TRUE AND item <> ''
     ORDER BY item`,
  );
  res.json({ areas: rows.map((row) => row.area) });
});

export const getMentor = asyncHandler(async (req, res) => {
  const { rows } = await pool.query(
    `SELECT u.id, u.full_name, COALESCE(mp.areas, '{}') AS areas, COALESCE(mp.description, '') AS description
     FROM users u LEFT JOIN mentor_profiles mp ON mp.user_id = u.id
     WHERE u.id = $1 AND u.role = 'mentor' AND u.is_active = TRUE`,
    [req.params.id],
  );
  if (!rows[0]) throw new HttpError(404, 'Mentor no encontrado.');
  res.json({ mentor: rows[0] });
});

export const updateMentorProfile = asyncHandler(async (req, res) => {
  const areas = Array.isArray(req.body.areas)
    ? req.body.areas.map((area) => String(area).trim()).filter(Boolean).slice(0, 20)
    : String(req.body.areas || '').split(',').map((area) => area.trim()).filter(Boolean).slice(0, 20);
  const description = String(req.body.description || '').trim().slice(0, 1500);
  const { rows } = await pool.query(
    `INSERT INTO mentor_profiles (user_id, areas, description, updated_at)
     VALUES ($1, $2, $3, NOW())
     ON CONFLICT (user_id) DO UPDATE SET areas = EXCLUDED.areas,
       description = EXCLUDED.description, updated_at = NOW()
     RETURNING user_id, areas, description`,
    [req.user.id, areas, description],
  );
  res.json({ profile: rows[0] });
});


export const getOwnMentorProfile = asyncHandler(async (req, res) => {
  const { rows } = await pool.query(
    'SELECT user_id, areas, description FROM mentor_profiles WHERE user_id = $1',
    [req.user.id],
  );
  res.json({ profile: rows[0] || { user_id: req.user.id, areas: [], description: '' } });
});
