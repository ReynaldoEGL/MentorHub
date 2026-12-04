import { APP_TIMEZONE } from '../utils/dates';
import { useCallback, useEffect, useState } from 'react';
import { Download, Search, ShieldCheck, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import api, { getApiError, fetchAllPages } from '../api/client';
import Pagination from '../components/Pagination';

const roles = { admin: 'Administrador', mentor: 'Mentor', mentorado: 'Tutorado' };
const formatted = (value) => new Intl.DateTimeFormat('es-MX', { timeZone: APP_TIMEZONE, dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));

export default function AdminPage() {
  const [users, setUsers] = useState([]);
  const [stats, setStats] = useState(null);
  const [offerings, setOfferings] = useState([]);
  const [mentees, setMentees] = useState([]);
  const [selectedMentees, setSelectedMentees] = useState({});
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [userPage, setUserPage] = useState(1);
  const [userPagination, setUserPagination] = useState(null);
  const [offeringPage, setOfferingPage] = useState(1);
  const [offeringPagination, setOfferingPagination] = useState(null);

  const load = useCallback(async () => {
    const [userResult, statsResult, offerResult, menteeResult] = await Promise.all([
      api.get('/admin/usuarios', { params: { search, page: userPage } }),
      api.get('/admin/estadisticas'),
      api.get('/tutorias', { params: { page: offeringPage } }),
      fetchAllPages('/tutorias/tutorados', 'mentees'),
    ]);
    setUsers(userResult.data.users); setUserPagination(userResult.data.pagination);
    setStats(statsResult.data.stats);
    setOfferings(offerResult.data.offerings); setOfferingPagination(offerResult.data.pagination);
    setMentees(menteeResult);
  }, [search, userPage, offeringPage]);
  useEffect(() => { load().catch((err) => setError(getApiError(err))); }, [load]);

  const changeRole = async (userId, role) => {
    if (role === 'admin' && !window.confirm('¿Promover esta cuenta a administrador? El rol será permanente desde la plataforma.')) return;
    setBusyId(userId); setError(''); setMessage('');
    try { await api.patch(`/admin/usuarios/${userId}/rol`, { role }); await load(); setMessage('Rol actualizado.'); }
    catch (err) { setError(getApiError(err)); }
    finally { setBusyId(null); }
  };

  const toggleActive = async (user) => {
    setBusyId(user.id); setError(''); setMessage('');
    try { await api.patch(`/admin/usuarios/${user.id}/activo`, { is_active: !user.is_active }); await load(); setMessage('Estado de la cuenta actualizado.'); }
    catch (err) { setError(getApiError(err)); }
    finally { setBusyId(null); }
  };

  const assign = async (item) => {
    const menteeId = selectedMentees[item.id];
    if (!menteeId) return setError('Primero selecciona un tutorado.');
    if (!window.confirm(`¿Asignar al tutorado seleccionado a "${item.topic}"?`)) return;
    setBusyId(item.id); setError(''); setMessage('');
    try {
      await api.post(`/tutorias/${item.id}/asignar`, { mentee_id: menteeId });
      setMessage('Asignación individual realizada. Mentor y tutorado fueron notificados.');
      setSelectedMentees((old) => ({ ...old, [item.id]: '' }));
      await load();
    } catch (err) { setError(getApiError(err)); }
    finally { setBusyId(null); }
  };

  const exportCsv = async () => {
    setError('');
    try {
      const { data } = await api.get('/admin/reportes/citas.csv', { responseType: 'blob' });
      const url = URL.createObjectURL(data);
      const link = document.createElement('a'); link.href = url; link.download = 'mentorhub-tutorias.csv'; link.click();
      URL.revokeObjectURL(url);
    } catch (err) { setError(getApiError(err)); }
  };

  return <>
    <div className="page-heading"><div><span className="eyebrow">CONTROL DEL SISTEMA</span><h1>Administración</h1>
      <p>Solo el administrador asigna estudiantes a las tutorías individuales registradas por los mentores.</p></div>
      <button className="button button-primary" onClick={exportCsv}><Download size={15}/> Exportar CSV</button></div>
    {error && <div className="form-error detail-alert">{error}</div>}
    {message && <div className="form-success detail-alert">{message}</div>}
    {stats && <div className="stats-grid admin-stats">{[
      ['Usuarios activos', stats.active_users], ['Mentores activos', stats.active_mentors],
      ['Total de citas', stats.total_appointments], ['Tutorías libres', stats.open_offerings],
      ['Confirmadas', stats.confirmed_appointments], ['Realizadas', stats.completed_appointments],
      ['Canceladas', stats.cancelled_appointments], ['Rechazadas', stats.rejected_appointments], ['Solicitudes pendientes', stats.pending_appointments], ['Total de usuarios', stats.total_users],
      ['Documentos pendientes', stats.pending_documents], ['Documentos por revisar', stats.documents_to_review],
      ['Documentos vencidos', stats.overdue_documents], ['Documentos rechazados', stats.rejected_documents], ['Documentos aceptados', stats.accepted_documents],
    ].map(([label, value]) => <div className="stat-card" key={label}><div className="stat-icon"><ShieldCheck size={18}/></div><span>{label}</span><strong>{value}</strong></div>)}</div>}

    {stats && <section className="panel table-panel" style={{ marginBottom: 20 }}>
      <div className="table-toolbar"><div className="panel-title"><h2>Tutorías por mentor</h2></div></div>
      <div className="table-scroll"><table><thead><tr><th>Mentor</th><th>Total</th><th>Confirmadas</th><th>Realizadas</th><th>Canceladas</th></tr></thead><tbody>
        {stats.appointments_by_mentor.map((row) => <tr key={row.mentor_id}><td><strong>{row.mentor_name}</strong></td><td>{row.total}</td><td>{row.confirmed}</td><td>{row.completed}</td><td>{row.cancelled}</td></tr>)}
        {!stats.appointments_by_mentor.length && <tr><td colSpan="5"><div className="empty-state">Todavía no hay mentores activos.</div></td></tr>}
      </tbody></table></div>
    </section>}

    <section className="panel table-panel" style={{ marginBottom: 20 }}>
      <div className="table-toolbar"><div className="panel-title"><h2>Asignación de tutorías individuales</h2></div><span className="count-pill">{stats?.open_offerings ?? 0} disponibles</span></div>
      <p className="hint" style={{ margin: '6px 0 15px' }}>El mentor registra una tutoría con una sola plaza. Selecciona a un tutorado activo y confirma la asignación. Después podrás consultar la cita en Todas las tutorías.</p>
      <div className="table-scroll"><table><thead><tr><th>Tutoría</th><th>Mentor</th><th>Fecha</th><th>Estado</th><th>Tutorado</th><th>Acción</th></tr></thead><tbody>
        {offerings.map((item) => {
          const available = item.status === 'abierta' && !item.appointment_id && new Date(item.start_at) > new Date();
          const status = item.status === 'cancelada' ? 'Retirada o cancelada' : item.appointment_status === 'solicitada' ? 'Solicitud pendiente de administración' : item.appointment_status === 'realizada' ? 'Realizada' : item.appointment_id ? 'Asignada' : available ? 'Sin asignar' : 'Vencida';
          return <tr key={item.id}>
            <td><strong>{item.topic}</strong><span className="table-sub">{item.modality === 'en_linea' ? 'En línea' : 'Presencial'}</span></td>
            <td>{item.mentor_name}</td><td>{formatted(item.start_at)}</td>
            <td><span className={`status status-${item.appointment_id ? item.appointment_status : item.status === 'cancelada' ? 'cancelada' : 'solicitada'}`}>{status}</span></td>
            <td>{item.mentee_name || (available ? <select className="compact-select" aria-label={`Tutorado para ${item.topic}`} value={selectedMentees[item.id] || ''} onChange={(e) => setSelectedMentees((old) => ({ ...old, [item.id]: e.target.value }))}>
              <option value="">Seleccionar tutorado</option>
              {mentees.map((mentee) => <option key={mentee.id} value={mentee.id}>{mentee.full_name} ({mentee.email})</option>)}
            </select> : '—')}</td>
            <td>{available ? <button className="button button-small" disabled={busyId === item.id || !selectedMentees[item.id]} onClick={() => assign(item)}>Asignar</button>
              : item.appointment_id ? <Link className="text-action" to={`/app/citas/${item.appointment_id}`}>Abrir cita</Link> : '—'}</td>
          </tr>;
        })}
        {!offerings.length && <tr><td colSpan="6"><div className="empty-state">No hay tutorías publicadas. Pide a un mentor que configure su disponibilidad y registre una tutoría.</div></td></tr>}
      </tbody></table></div>
      <Pagination pagination={offeringPagination} onPageChange={setOfferingPage} />
    </section>

    <section className="panel table-panel"><div className="table-toolbar"><div className="panel-title"><h2><Users size={17}/> Cuentas y roles</h2></div>
      <div className="admin-search"><Search size={15}/><input value={search} onChange={(e) => { setSearch(e.target.value); setUserPage(1); }} placeholder="Buscar nombre o correo"/></div></div>
      <p className="hint" style={{ margin: '6px 0 15px' }}>
        Por seguridad, los roles de administrador están protegidos: nadie puede retirarlos ni desactivar esas cuentas desde el panel.
      </p>
      <div className="table-scroll"><table><thead><tr><th>Nombre</th><th>Correo</th><th>Rol</th><th>Estado</th><th>Acción</th></tr></thead><tbody>
        {users.map((item) => <tr key={item.id}><td><strong>{item.full_name}</strong><span className="table-sub">Alta: {new Date(item.created_at).toLocaleDateString('es-MX', { timeZone: APP_TIMEZONE })}</span></td>
          <td>{item.email}</td><td>{item.role === 'admin' ? (
            <span className="status status-realizada" title="El rol de administrador no puede modificarse desde el panel"><ShieldCheck size={13} style={{ verticalAlign: 'middle', marginRight: 4 }}/> Administrador protegido</span>
          ) : (
            <select className="role-select" aria-label={`Rol de ${item.full_name}`} value={item.role} disabled={busyId === item.id} onChange={(e) => changeRole(item.id, e.target.value)}>
              {Object.entries(roles).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          )}</td><td><span className={`status ${item.is_active ? 'status-realizada' : 'status-cancelada'}`}>{item.is_active ? 'Activo' : 'Inactivo'}</span></td>
          <td>{item.role === 'admin' && item.is_active ? (
            <span className="status status-realizada" title="Las cuentas administradoras no pueden desactivarse">Protegido</span>
          ) : (
            <button className={`button button-small ${item.is_active ? 'button-outline-danger' : 'button-primary'}`} disabled={busyId === item.id} onClick={() => toggleActive(item)}>{item.is_active ? 'Desactivar' : 'Activar'}</button>
          )}</td></tr>)}
        {!users.length && <tr><td colSpan="5"><div className="empty-state">No hay usuarios para mostrar.</div></td></tr>}
      </tbody></table></div>
      <Pagination pagination={userPagination} onPageChange={setUserPage} />
    </section>
  </>;
}
