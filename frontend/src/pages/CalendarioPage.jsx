import { useEffect, useMemo, useState } from 'react';
import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/daygrid';
import timeGridPlugin from '@fullcalendar/timegrid';
import listPlugin from '@fullcalendar/list';
import luxonPlugin from '@fullcalendar/luxon3';
import { APP_TIMEZONE, localDate } from '../utils/dates';
import esLocale from '@fullcalendar/core/locales/es';
import { useNavigate } from 'react-router-dom';
import api, { getApiError, fetchAllPages } from '../api/client';
import { useAuth } from '../context/AuthContext';

const colors = { solicitada: '#c98a1b', confirmada: '#2f7d5b', realizada: '#64748b', cancelada: '#b9bfc9', rechazada: '#b9bfc9' };
const labels = { solicitada: 'Solicitada', confirmada: 'Confirmada', realizada: 'Realizada', cancelada: 'Cancelada', rechazada: 'Rechazada' };

// Calendario personal: citas del usuario (mentor o mentorado) y, para el mentor, sus tutorías
// publicadas que todavía nadie reserva. Al hacer clic en una cita se abre su detalle.
export default function CalendarioPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const isMentor = user?.role === 'mentor';
  const [range, setRange] = useState(null);
  const [appointments, setAppointments] = useState([]);
  const [offerings, setOfferings] = useState([]);
  const [showClosed, setShowClosed] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!range) return;
    const controller = new AbortController();
    const params = { desde: range.from, hasta: range.to };
    setError('');
    Promise.all([
      fetchAllPages('/citas', 'appointments', params, controller.signal),
      isMentor ? fetchAllPages('/tutorias', 'offerings', params, controller.signal) : Promise.resolve([]),
    ]).then(([citas, ofertas]) => {
      if (controller.signal.aborted) return;
      setAppointments(citas); setOfferings(ofertas);
    }).catch(err => { if (!controller.signal.aborted) setError(getApiError(err)); });
    return () => controller.abort();
  }, [range, isMentor]);

  const events = useMemo(() => {
    const fromAppointments = appointments
      .filter((item) => showClosed || !['cancelada', 'rechazada'].includes(item.status))
      .map((item) => ({
        id: `cita-${item.id}`, title: `${item.topic} · ${isMentor ? item.mentee_name : item.mentor_name}`,
        start: item.start_at, end: item.end_at, color: colors[item.status], extendedProps: { appointmentId: item.id, status: item.status },
      }));
    const free = offerings
      .filter((item) => item.status === 'abierta' && !item.appointment_id && new Date(item.start_at) > new Date()
        && range && localDate(new Date(item.start_at)) >= range.from && localDate(new Date(item.start_at)) <= range.to)
      .map((item) => ({
        id: `oferta-${item.id}`, title: `Libre: ${item.topic}`, start: item.start_at, end: item.end_at,
        color: '#ffffff', textColor: '#315f92', borderColor: '#315f92', extendedProps: { status: 'libre' },
      }));
    return [...fromAppointments, ...free];
  }, [appointments, offerings, showClosed, isMentor, range]);

  return <>
    <div className="page-heading"><div><span className="eyebrow">AGENDA</span><h1>Mi calendario</h1><p>{isMentor ? 'Tus tutorías, solicitudes pendientes y horarios aún libres.' : 'Tus tutorías solicitadas y confirmadas.'}</p></div></div>
    {error && <div className="form-error detail-alert">{error}</div>}
    <div className="calendar-legend">
      {['solicitada', 'confirmada', 'realizada'].map((status) => <span key={status}><i style={{ background: colors[status] }} /> {labels[status]}</span>)}
      {isMentor && <span><i className="legend-free" /> Libre</span>}
      <label><input type="checkbox" checked={showClosed} onChange={(e) => setShowClosed(e.target.checked)} /> Mostrar canceladas y rechazadas</label>
    </div>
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
        noEventsText="No hay tutorías en este periodo"
        eventTimeFormat={{ hour: '2-digit', minute: '2-digit', hour12: false }}
        datesSet={(info) => setRange({ from: localDate(info.start), to: localDate(new Date(info.end.getTime() - 1)) })}
        eventClick={(info) => {
          info.jsEvent.preventDefault();
          const { appointmentId } = info.event.extendedProps;
          if (appointmentId) navigate(`/app/citas/${appointmentId}`);
        }}
      />
    </section>
  </>;
}
