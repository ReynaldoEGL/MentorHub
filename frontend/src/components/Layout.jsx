import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { Bell, CalendarDays, GraduationCap, LayoutDashboard, LogOut, Users, Settings } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import api, { getApiError } from '../api/client';
import { formatDateTime } from '../utils/dates.js';

const roleLabels = { admin: 'Administrador', mentor: 'Mentor', mentorado: 'Mentorado' };

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState([]);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [noticePage, setNoticePage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [noticeError, setNoticeError] = useState('');
  const [reload, setReload] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    api.get('/notificaciones', { params: { page: noticePage, limit: 8 }, signal: controller.signal })
      .then(({ data }) => { if (!controller.signal.aborted) { setNotifications(data.notifications); setUnread(data.unread); setTotalPages(data.pagination.totalPages); setNoticeError(''); } })
      .catch(error => { if (!controller.signal.aborted) setNoticeError(getApiError(error)); });
    return () => controller.abort();
  }, [user?.id, noticePage, reload, notificationsOpen]);
  const links = [
    { to: '/app', label: 'Resumen', icon: LayoutDashboard, end: true },
    ...(user?.role === 'mentorado' ? [{ to: '/app/reservar', label: 'Tutorías disponibles', icon: CalendarDays }] : []),
    ...(user?.role !== 'mentor' ? [{ to: '/app/mentores', label: 'Directorio de mentores', icon: Users }] : []),
    ...(user?.role === 'mentor' ? [{ to: '/app/tutorias', label: 'Mis tutorías ofertadas', icon: GraduationCap }] : []),
    ...(['mentor', 'mentorado'].includes(user?.role) ? [{ to: '/app/calendario', label: 'Mi calendario', icon: CalendarDays }] : []),
    ...(user?.role === 'mentor' ? [{ to: '/app/disponibilidad', label: 'Mi disponibilidad', icon: CalendarDays }] : []),
    { to: '/app/citas', label: user?.role === 'admin' ? 'Todas las tutorías' : 'Mis tutorías', icon: GraduationCap },
    { to: '/app/documentos', label: 'Documentos', icon: Bell },
    ...(user?.role === 'admin' ? [{ to: '/app/admin', label: 'Administración', icon: Settings }] : []),
  ];

  const openNotification = async (item) => {
    try { await api.patch(`/notificaciones/${item.id}/leer`); } catch (error) { setNoticeError(getApiError(error)); return; }
    setNotifications((old) => old.map((notice) => notice.id === item.id ? { ...notice, is_read: true } : notice));
    setUnread((count) => Math.max(0, count - (item.is_read ? 0 : 1)));
    setNotificationsOpen(false);
    if (item.resource_type === 'appointment' || item.resource_type === 'evidence') navigate(`/app/citas/${item.resource_id}`);
    else if (item.resource_type === 'document_request') navigate('/app/documentos');
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand"><span className="brand-mark">M</span><span>Mentor<span className="brand-accent">Hub</span></span></div>
        <div className="sidebar-label">ESPACIO DE TRABAJO</div>
        <nav className="side-nav">
          {links.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
              <Icon size={18} strokeWidth={1.8} /><span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="profile-mini"><div className="avatar">{user?.full_name?.slice(0, 1).toUpperCase()}</div><div className="profile-copy"><strong>{user?.full_name}</strong><span>{roleLabels[user?.role]}</span></div></div>
          <button className="nav-link logout-link" onClick={handleLogout}><LogOut size={18} /><span>Cerrar sesión</span></button>
        </div>
      </aside>
      <main className="main-area">
        <header className="topbar"><div><span className="topbar-kicker">PLATAFORMA ACADÉMICA</span><strong>Tu espacio de mentoría</strong></div><div className="topbar-user"><div className="notification-wrap"><button className="notification-button" onClick={() => setNotificationsOpen((open) => !open)} aria-label="Notificaciones"><Bell size={18}/>{unread > 0 && <span className="notification-dot">{unread > 9 ? '9+' : unread}</span>}</button>{notificationsOpen && <div className="notification-popover"><div className="notification-head"><strong>Notificaciones</strong><button onClick={async () => { try { await api.patch('/notificaciones/leer-todas'); setReload(v => v + 1); } catch(error) { setNoticeError(getApiError(error)); } }}>Marcar leídas</button></div>{notifications.map((item) => <button key={item.id} className={`notification-item ${item.is_read ? '' : 'unread'}`} onClick={() => openNotification(item)}><span>{item.message}</span><small>{formatDateTime(item.created_at)}</small></button>)}{noticeError && <p role="alert">{noticeError}</p>}{totalPages > 1 && <div className="notification-head"><button disabled={noticePage <= 1} onClick={() => setNoticePage(v => v-1)}>Anterior</button><span>{noticePage}/{totalPages}</span><button disabled={noticePage >= totalPages} onClick={() => setNoticePage(v => v+1)}>Siguiente</button></div>}{!noticeError && !notifications.length && <p className="empty-state">Todavía no tienes notificaciones.</p>}</div>}</div><span>{user?.full_name}</span><div className="avatar avatar-small">{user?.full_name?.slice(0, 1).toUpperCase()}</div></div></header>
        <div className="page-content"><Outlet /></div>
      </main>
    </div>
  );
}
