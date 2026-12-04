import { useEffect, useMemo, useState } from 'react';
import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/daygrid';
import timeGridPlugin from '@fullcalendar/timegrid';
import listPlugin from '@fullcalendar/list';
import luxonPlugin from '@fullcalendar/luxon3';
import { APP_TIMEZONE, localDate } from '../utils/dates';
import esLocale from '@fullcalendar/core/locales/es';
import { CalendarCheck, Clock3, MapPin, UserRound } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import api, { getApiError, fetchAllPages } from '../api/client';

const dateLabel = (value) => new Intl.DateTimeFormat('es-MX', { timeZone: APP_TIMEZONE, dateStyle: 'full', timeStyle: 'short' }).format(new Date(value));
const modalityLabel = { presencial: 'Presencial', en_linea: 'En línea' };

// Catálogo de consulta, sin reservas autónomas.
export default function ReservarPage() {
  const [params] = useSearchParams();
  const [filters, setFilters] = useState({ area: '', mentor: params.get('mentor') || '', modalidad: '' });
  const [range, setRange] = useState(null);
  const [offerings, setOfferings] = useState([]);
  const [areas, setAreas] = useState([]);
  const [mentors, setMentors] = useState([]);
  const [selected, setSelected] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/mentores/areas').then(({ data }) => setAreas(data.areas)).catch(() => {});
    fetchAllPages('/mentores', 'mentors').then(setMentors).catch(err => setError(getApiError(err)));
  }, []);

  useEffect(() => {
    if (!range) return;
    const controller = new AbortController();
    const query = { desde: range.from, hasta: range.to };
    for (const [key, value] of Object.entries(filters)) if (value) query[key] = value;
    setSelected(null); setError('');
    fetchAllPages('/tutorias/disponibles', 'offerings', query, controller.signal)
      .then(items => { if (!controller.signal.aborted) setOfferings(items); })
      .catch(err => { if (!controller.signal.aborted) setError(getApiError(err)); });
    return () => controller.abort();
  }, [range, filters]);

  const events = useMemo(() => offerings.map((item) => ({
    id: item.id, title: `${item.topic} · ${item.mentor_name}`, start: item.start_at, end: item.end_at, extendedProps: item,
  })), [offerings]);

  const setFilter = (key) => (event) => { setFilters((old) => ({ ...old, [key]: event.target.value })); setSelected(null); };

  return <>
    <div className="page-heading"><div><span className="eyebrow">HORARIOS</span><h1>Tutorías disponibles</h1><p>Consulta las tutorías publicadas. Solo administración puede asignarte una plaza.</p></div>
      <Link className="button button-outline" to="/app/mentores">Ver directorio</Link></div>
    {error && <div className="form-error detail-alert">{error}</div>}
    <div className="directory-filters">
      <select className="compact-select" value={filters.area} onChange={setFilter('area')} aria-label="Filtrar por área"><option value="">Todas las áreas</option>{areas.map((item) => <option key={item} value={item}>{item}</option>)}</select>
      <select className="compact-select" value={filters.mentor} onChange={setFilter('mentor')} aria-label="Filtrar por mentor"><option value="">Todos los mentores</option>{mentors.map((item) => <option key={item.id} value={item.id}>{item.full_name}</option>)}</select>
      <select className="compact-select" value={filters.modalidad} onChange={setFilter('modalidad')} aria-label="Filtrar por modalidad"><option value="">Cualquier modalidad</option><option value="presencial">Presencial</option><option value="en_linea">En línea</option></select>
    </div>
    <div className="two-column-layout reserve-layout">
      <section className="panel calendar-panel">
        <FullCalendar
          plugins={[dayGridPlugin, timeGridPlugin, listPlugin, luxonPlugin]}
          timeZone={APP_TIMEZONE}
          locale={esLocale}
          initialView="dayGridMonth"
          headerToolbar={{ left: 'prev,next today', center: 'title', right: 'dayGridMonth,timeGridWeek,listMonth' }}
          buttonText={{ today: 'Hoy', month: 'Mes', week: 'Semana', list: 'Lista' }}
          events={events}
          height="auto"
          noEventsText="No hay tutorías disponibles en este periodo"
          eventTimeFormat={{ hour: '2-digit', minute: '2-digit', hour12: false }}
          datesSet={(info) => { const last = new Date(info.end.getTime() - 1); setRange({ from: localDate(info.start), to: localDate(last) }); }}
          eventClick={(info) => { info.jsEvent.preventDefault(); setSelected(info.event.extendedProps); }}
        />
      </section>
      <section className="panel reserve-detail">
        {selected ? <>
          <div className="panel-title"><h2>{selected.topic}</h2></div>
          <div className="detail-grid">
            <div><span>Mentor</span><strong><UserRound size={13} /> {selected.mentor_name}</strong></div>
            <div><span>Modalidad</span><strong><MapPin size={13} /> {modalityLabel[selected.modality]}</strong></div>
            <div className="detail-wide"><span>Horario</span><strong><Clock3 size={13} /> {dateLabel(selected.start_at)} — {new Intl.DateTimeFormat('es-MX', { timeZone: APP_TIMEZONE, timeStyle: 'short' }).format(new Date(selected.end_at))}</strong></div>
            {selected.mentor_areas?.length > 0 && <div className="detail-wide"><span>Áreas</span><div className="tag-list">{selected.mentor_areas.map((item) => <span key={item}>{item}</span>)}</div></div>}
          </div>
          <p className="hint">Contacta a administración para que te asigne la tutoría. No puedes reservar por tu cuenta.</p>
        </> : <div className="empty-state"><CalendarCheck size={22} /><strong>Selecciona una tutoría</strong><span>Haz clic en una tutoría del calendario para ver sus detalles.</span></div>}
      </section>
    </div>
  </>;
}
