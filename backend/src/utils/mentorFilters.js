// Construye el WHERE del directorio de mentores. Devuelve el SQL y sus parámetros
// (siempre parametrizados). Filtros: `search` (nombre, descripción o área) y `area` (exacta,
// sin distinguir mayúsculas).
export function buildMentorFilter({ search, area } = {}) {
  const params = [];
  const conditions = ["u.role = 'mentor'", 'u.is_active = TRUE'];
  const text = String(search ?? '').trim();
  if (text) {
    params.push(`%${text}%`);
    const n = params.length;
    conditions.push(`(u.full_name ILIKE $${n} OR COALESCE(mp.description, '') ILIKE $${n} OR array_to_string(COALESCE(mp.areas, '{}'), ',') ILIKE $${n})`);
  }
  const areaText = String(area ?? '').trim();
  if (areaText) {
    params.push(areaText.toLowerCase());
    conditions.push(`EXISTS (SELECT 1 FROM unnest(COALESCE(mp.areas, '{}')) AS item WHERE lower(item) = $${params.length})`);
  }
  return { where: conditions.join(' AND '), params };
}
