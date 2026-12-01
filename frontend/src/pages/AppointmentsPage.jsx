import { useCallback, useEffect, useState } from 'react';
import { CircleX, ExternalLink } from 'lucide-react';
import { Link } from 'react-router-dom';
import api, { getApiError, getApiErrorCode } from '../api/client';
import { useAuth } from '../context/AuthContext';
import Pagination from '../components/Pagination';

const statuses = { solicitada: 'Solicitada', confirmada: 'Confirmada', rechazada: 'Rechazada', cancelada: 'Cancelada', realizada: 'Realizada' };
const formatDate = (value) => new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));

export default function AppointmentsPage() {
  const { user } = useAuth();
  const [appointments, setAppointments] = useState([]);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [filter, setFilter] = useState('todas');
  const [busy, setBusy] = useState(false);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState(null);
  const [summary, setSummary] = useState(null);
  const load = useCallback(async () => {
    const params = { page };
    if (filter !== 'todas') params.estado = filter;
    const { data } = await api.get('/citas', { params });
    setAppointments(data.appointments); setPagination(data.pagination); setSummary(data.summary);
  }, [page, filter]);
  useEffect(() => { load().catch((err) => setError(getApiError(err))); }, [load]);

  const updateStatus = async (item, status, force = false) => {
    if (status === 'cancelada' && !force && !window.confirm(`¿Cancelar la tutoría "${item.topic}"? Quedará en el historial y se avisará a la otra parte.`)) return;
    setError(''); setMessage(''); setBusy(true);
    try {
      await api.patch(`/citas/${item.id}/estado`, force ? { status, force: true } : { status });
      setMessage('Estado actualizado correctamente.'); await load();
    } catch (err) {
      // Faltan menos horas que el mínimo configurado: el administrador puede forzar la cancelación.
      if (user?.role === 'admin' && getApiErrorCode(err) === 'CANCELACION_TARDIA' && window.confirm(`${getApiError(err)}\n\n¿Forzar la cancelación de "${item.topic}"?`)) {
        setBusy(false);
        return updateStatus(item, status, true);
      }
      setError(getApiError(err));
    }
    finally { setBusy(false); }
  };

  return <>
    <div className="page-heading"><div><span className="eyebrow">SEGUIMIENTO</span><h1>{user?.role === 'admin' ? 'Todas las tutorías' : 'Mis tutorías'}</h1>
      <p>{user?.role === 'mentorado' ? 'Tus solicitudes y tutorías confirmadas. Puedes cancelar con al menos 24 h de anticipación.' : user?.role === 'mentor' ? 'Confirma o rechaza las solicitudes de tus tutorados y da seguimiento a las sesiones.' : 'Consulta las tutorías individuales y da seguimiento a las sesiones.'}</p></div>
      <div className="count-card"><strong>{summary?.total ?? 0}</strong><span>sesiones registradas</span></div></div>
    {error && <div className="form-error detail-alert">{error}</div>}
    {message && <div className="form-success detail-alert">{message}</div>}
    <section className="panel table-panel"><div className="table-toolbar"><div className="panel-title"><h2>Historial de tutorías</h2></div>
      <select className="compact-select" value={filter} onChange={(e) => { setFilter(e.target.value); setPage(1); }}><option value="todas">Todos los estados</option>
        {Object.entries(statuses).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select></div>
      <div className="table-scroll"><table><thead><tr><th>Tutoría</th><th>Mentor</th><th>Tutorado</th><th>Fecha</th><th>Estado</th><th>Acciones</th></tr></thead><tbody>
        {appointments.map((item) => <tr key={item.id}><td><strong>{item.topic}</strong><span className="table-sub">{item.modality === 'en_linea' ? 'En línea' : 'Presencial'}</span></td>
          <td>{item.mentor_name}</td><td>{item.mentee_name}</td><td>{formatDate(item.start_at)}<span className="table-sub">hasta {new Date(item.end_at).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })}</span></td>
          <td><span className={`status status-${item.status}`}>{statuses[item.status]}</span></td><td><div className="action-row"><Link className="text-action" to={`/app/citas/${item.id}`} title="Ver detalles"><ExternalLink size={15}/> Abrir</Link>
            {user?.role === 'mentor' && item.status === 'confirmada' && new Date(item.end_at) <= new Date() && <button disabled={busy} className="button button-small" onClick={() => updateStatus(item, 'realizada')}>Marcar realizada</button>}
            {user?.role === 'mentor' && item.status === 'solicitada' && new Date(item.start_at) > new Date() && <><button disabled={busy} className="button button-small" onClick={() => updateStatus(item, 'confirmada')}>Confirmar</button><button disabled={busy} className="button button-small button-outline" onClick={() => updateStatus(item, 'rechazada')}>Rechazar</button></>}
            {user?.role === 'admin' && item.status === 'solicitada' && !item.offering_id && <><button disabled={busy} className="button button-small" onClick={() => updateStatus(item, 'confirmada')}>Aceptar antigua</button><button disabled={busy} className="button button-small" onClick={() => updateStatus(item, 'rechazada')}>Rechazar</button></>}
            {['solicitada', 'confirmada'].includes(item.status) && new Date(item.start_at) > new Date() && <button disabled={busy} className="icon-button danger" onClick={() => updateStatus(item, 'cancelada')} title="Cancelar tutoría"><CircleX size={15}/></button>}
          </div></td></tr>)}
        {!appointments.length && <tr><td colSpan="6"><div className="empty-state">No hay tutorías para este filtro.</div></td></tr>}
      </tbody></table></div>
      <Pagination pagination={pagination} onPageChange={setPage} />
    </section>
  </>;
}
