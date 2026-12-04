// Paginación de listados: ?page=2&limit=20
// Los valores no numéricos o fuera de rango se corrigen en lugar de rechazar la petición.
export function parsePagination(query = {}, { defaultLimit = 20, maxLimit = 100 } = {}) {
  const toInt = (value) => {
    const number = Number.parseInt(String(value ?? ''), 10);
    return Number.isSafeInteger(number) ? number : null;
  };
  const page = Math.min(1000000, Math.max(1, toInt(query.page) ?? 1));
  const limit = Math.min(maxLimit, Math.max(1, toInt(query.limit) ?? defaultLimit));
  return { page, limit, offset: (page - 1) * limit };
}

export function buildPagination(total, page, limit) {
  return { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) };
}
