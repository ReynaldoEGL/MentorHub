import { useEffect, useState } from 'react';
import { CalendarDays, Search, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api, { getApiError } from '../api/client';
import Pagination from '../components/Pagination';

const initials = (name) => name.split(' ').slice(0, 2).map((part) => part[0]).join('').toUpperCase();

// Directorio de mentores con filtro por área (RF-05). Lo ven el mentorado y el administrador.
export default function MentoresPage() {
  const { user } = useAuth();
  const [mentors, setMentors] = useState([]);
  const [areas, setAreas] = useState([]);
  const [search, setSearch] = useState('');
  const [area, setArea] = useState('');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/mentores/areas').then(({ data }) => setAreas(data.areas)).catch(() => {});
  }, []);

  useEffect(() => {
    // Pequeña espera al escribir para no consultar la API en cada tecla.
    const timer = setTimeout(() => {
      setLoading(true);
      api.get('/mentores', { params: { search: search || undefined, area: area || undefined, page, limit: 12 } })
        .then(({ data }) => { setMentors(data.mentors); setPagination(data.pagination); setError(''); })
        .catch((err) => setError(getApiError(err)))
        .finally(() => setLoading(false));
    }, 250);
    return () => clearTimeout(timer);
  }, [search, area, page]);

  return <>
    <div className="page-heading"><div><span className="eyebrow">DIRECTORIO</span><h1>Mentores</h1><p>Consulta a los mentores activos y filtra por área de especialidad.</p></div>
      {pagination && <span className="directory-count"><Users size={14} /> {pagination.total} mentores</span>}</div>
    {error && <div className="form-error">{error}</div>}
    <div className="directory-filters">
      <label className="search-panel"><Search size={16} /><input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Buscar por nombre, descripción o área" /></label>
      <select className="compact-select" value={area} onChange={(e) => { setArea(e.target.value); setPage(1); }} aria-label="Filtrar por área">
        <option value="">Todas las áreas</option>
        {areas.map((item) => <option key={item} value={item}>{item}</option>)}
      </select>
    </div>
    <div className="mentor-grid">{mentors.map((mentor, index) => <article className="mentor-card" key={mentor.id}>
      <div className="mentor-name-row"><div className={`mentor-avatar tone-${index % 4}`}>{initials(mentor.full_name)}</div><h2>{mentor.full_name}</h2></div>
      <div className="mentor-card-main">
        <p>{mentor.description || 'Este mentor aún no agrega una descripción.'}</p>
        <div className="tag-list">{mentor.areas.map((item) => <span key={item}>{item}</span>)}</div>
      </div>
      {user?.role === 'mentorado' && <div className="mentor-card-footer"><span>Consulta sus horarios libres</span><Link className="icon-action" to={`/app/reservar?mentor=${mentor.id}`} aria-label={`Ver horarios de ${mentor.full_name}`}><CalendarDays size={14} /></Link></div>}
    </article>)}</div>
    {!loading && !mentors.length && <div className="empty-state"><Users size={22} /><strong>No hay mentores con esos filtros</strong><span>Prueba con otra búsqueda o área.</span></div>}
    <Pagination pagination={pagination} onPageChange={setPage} disabled={loading} />
  </>;
}
