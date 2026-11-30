import { ChevronLeft, ChevronRight } from 'lucide-react';

// Controles de paginación para listados. `pagination` es el objeto que devuelve la API:
// { page, limit, total, totalPages }. No se muestra si todo cabe en una sola página.
export default function Pagination({ pagination, onPageChange, disabled = false }) {
  if (!pagination || pagination.totalPages <= 1) return null;
  const { page, totalPages, total } = pagination;
  return (
    <nav className="pagination" aria-label="Paginación">
      <button type="button" className="button button-small" disabled={disabled || page <= 1} onClick={() => onPageChange(page - 1)}>
        <ChevronLeft size={14} /> Anterior
      </button>
      <span className="pagination-info">Página {page} de {totalPages} · {total} resultados</span>
      <button type="button" className="button button-small" disabled={disabled || page >= totalPages} onClick={() => onPageChange(page + 1)}>
        Siguiente <ChevronRight size={14} />
      </button>
    </nav>
  );
}
