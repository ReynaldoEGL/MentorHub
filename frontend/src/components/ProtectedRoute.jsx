import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function ProtectedRoute({ roles }) {
  const { user, loading, sessionError, retry, logout } = useAuth();
  if (loading) return <div className="screen-center"><span className="spinner" /> Cargando sesión…</div>;
  if (sessionError) return <div className="screen-center"><p>No fue posible verificar tu sesión: {sessionError}</p><button onClick={retry}>Reintentar</button><button onClick={logout}>Cerrar sesión</button></div>;
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/app" replace />;
  return <Outlet />;
}
