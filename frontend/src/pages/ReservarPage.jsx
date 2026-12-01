import { useCallback, useEffect, useMemo, useState } from 'react';
import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/daygrid';
import timeGridPlugin from '@fullcalendar/timegrid';
import listPlugin from '@fullcalendar/list';
import esLocale from '@fullcalendar/core/locales/es';
import { CalendarCheck, Clock3, MapPin, UserRound } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import api, { getApiError } from '../api/client';

const pad = (n) => String(n).padStart(2, '0');
const localDate = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const dateLabel = (value) => new Intl.DateTimeFormat('es-MX', { dateStyle: 'full', timeStyle: 'short' }).format(new Date(value));
const modalityLabel = { presencial: 'Presencial', en_linea: 'En línea' };

// Calendario de tutorías disponibles (RF-05) con filtros por área, mentor y modalidad,
// y reserva de una tutoría (RF-06): la solicitud queda pendiente hasta que el mentor responda.
export default function ReservarPage() {
  const [params] = useSearchParams();
  const [filters, setFilters] = useState({ area: '', mentor: params.get('mentor') || '', modalidad: '' });
  const [range, setRange] = useState(null);
  const [offerings, setOfferings] = useState([]);
  const [total, setTotal] = useState(0);
  const [areas, setAreas] = useState([]);
  const [mentors, setMentors] = useState([]);
  const [selected, setSelected] = useState(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.get('/mentores/areas').then(({ data }) => setAreas(data.areas)).catch(() => {});
    api.get('/mentores', { params: { limit: 100 } }).then(({ data }) => setMentors(data.mentors)).catch(() => {});
  }, []);

  const load = useCallback(async () => {
    if (!range) return;
    const query = { desde: range.from, hasta: range.to, limit: 100 };
    for (const [key, value] of Object.entries(filters)) if (value) query[key] = value;
    const { data } = await api.get('/tutorias/disponibles', { params: query });
    setOfferings(data.offerings); setTotal(data.pagination.total);
  }, [range, filters]);
  useEffect(() => { load().catch((err) => setError(getApiError(err))); }, [load]);

  const events = useMemo(() => offerings.map((item) => ({
    id: item.id, title: `${item.topic} · ${item.mentor_name}`, start: item.start_at, end: item.end_at, extendedProps: item,
  })), [offerings]);

  const reserve = async () => {
    setBusy(true); setError(''); setMessage('');
    try {
      await api.post(`/tutorias/${selected.id}/reservar`);
      setMessage('Solicitud enviada. El mentor la confirmará o rechazará; te avisaremos de su respuesta.');
      setSelected(null);
    } catch (err) { setError(getApiError(err)); }
    finally { setBusy(false); try { await load(); } catch {} }
  };

  const setFilter = (key) => (event) => { setFilters((old) => ({ ...old, [key]: event.target.value })); setSelected(null); };

  return <>
    <div className="page-heading"><div><span className="eyebrow">RESERVAS</span><h1>Reservar una tutoría</h1><p>Elige una tutoría disponible en el calendario y envía tu solicitud al mentor.</p></div>
      <Link className="button button-outline" to="/app/mentores">Ver directorio</Link></div>
    {message && <div className="form-success detail-alert">{message} <Link to="/app/citas">Ver mis tutorías</Link></div>}
    {error && <div className="form-error detail-alert">{error}</div>}
    <div className="directory-filters">
      <select className="compact-select" value={filters.area} onChange={setFilter('area')} aria-label="Filtrar por área"><option value="">Todas las áreas</option>{areas.map((item) => <option key={item} value={item}>{item}</option>)}</select>
      <select className="compact-select" value={filters.mentor} onChange={setFilter('mentor')} aria-label="Filtrar por mentor"><option value="">Todos los mentores</option>{mentors.map((item) => <option key={item.id} value={item.id}>{item.full_name}</option>)}</select>
      <select className="compact-select" value={filters.modalidad} onChange={setFilter('modalidad')} aria-label="Filtrar por modalidad"><option value="">Cualquier modalidad</option><option value="presencial">Presencial</option><option value="en_linea">En línea</option></select>
    </div>
    {total > offerings.length && <div className="review-note detail-alert">Hay {total} tutorías en este periodo y se muestran {offerings.length}. Filtra por mentor o área para verlas todas.</div>}
    <div className="two-column-layout reserve-layout">
      <section className="panel calendar-panel">
        <FullCalendar
          plugins={[dayGridPlugin, timeGridPlugin, listPlugin]}
          locale={esLocale}
          initialView="dayGridMonth"
          headerToolbar={{ left: 'prev,next today', center: 'title', right: 'dayGridMonth,timeGridWeek,listMonth' }}
          buttonText={{ today: 'Hoy', month: 'Mes', week: 'Semana', list: 'Lista' }}
          events={events}
          height="auto"
          noEventsText="No hay tutorías disponibles en este periodo"
          eventTimeFormat={{ hour: '2-digit', minute: '2-digit', hour12: false }}
          datesSet={(info) => { const last = new Date(info.end.getTime() - 1); setRange({ from: localDate(info.start), to: localDate(last) }); }}
          eventClick={(info) => { info.jsEvent.preventDefault(); setSelected(info.event.extendedProps); setMessage(''); }}
        />
      </section>
      <section className="panel reserve-detail">
        {selected ? <>
          <div className="panel-title"><h2>{selected.topic}</h2></div>
          <div className="detail-grid">
            <div><span>Mentor</span><strong><UserRound size={13} /> {selected.mentor_name}</strong></div>
            <div><span>Modalidad</span><strong><MapPin size={13} /> {modalityLabel[selected.modality]}</strong></div>
            <div className="detail-wide"><span>Horario</span><strong><Clock3 size={13} /> {dateLabel(selected.start_at)} — {new Intl.DateTimeFormat('es-MX', { timeStyle: 'short' }).format(new Date(selected.end_at))}</strong></div>
            {selected.mentor_areas?.length > 0 && <div className="detail-wide"><span>Áreas</span><div className="tag-list">{selected.mentor_areas.map((item) => <span key={item}>{item}</span>)}</div></div>}
          </div>
          <div className="form-actions reserve-actions"><button className="button button-primary" disabled={busy} onClick={reserve}><CalendarCheck size={16} /> {busy ? 'Enviando…' : 'Solicitar esta tutoría'}</button></div>
          <p className="hint">La tutoría quedará como “solicitada” hasta que el mentor la confirme.</p>
        </> : <div className="empty-state"><CalendarCheck size={22} /><strong>Selecciona una tutoría</strong><span>Haz clic en una tutoría del calendario para ver el detalle y reservarla.</span></div>}
      </section>
    </div>
  </>;
}
