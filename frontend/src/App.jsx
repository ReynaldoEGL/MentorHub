import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import Layout from './components/Layout';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import './styles.css';

const DashboardPage = lazy(() => import('./pages/DashboardPage'));

const MentoresPage = lazy(() => import('./pages/MentoresPage'));

const ReservarPage = lazy(() => import('./pages/ReservarPage'));

const CalendarioPage = lazy(() => import('./pages/CalendarioPage'));

const TutoriasPage = lazy(() => import('./pages/TutoriasPage'));

const AvailabilityPage = lazy(() => import('./pages/AvailabilityPage'));

const AppointmentsPage = lazy(() => import('./pages/AppointmentsPage'));

const AppointmentDetailPage = lazy(() => import('./pages/AppointmentDetailPage'));

const DocumentsPage = lazy(() => import('./pages/DocumentsPage'));

const AdminPage = lazy(() => import('./pages/AdminPage'));

const ForgotPasswordPage = lazy(() => import('./pages/ForgotPasswordPage'));

const ResetPasswordPage = lazy(() => import('./pages/ResetPasswordPage'));

export default function App() {
  return <BrowserRouter><AuthProvider><Suspense fallback={<div className="screen-center">Cargando…</div>}><Routes>
    <Route path="/" element={<Navigate to="/app" replace />} />
    <Route path="/login" element={<LoginPage />} />
    <Route path="/registro" element={<RegisterPage />} />
    <Route path="/recuperar" element={<ForgotPasswordPage />} />
    <Route path="/restablecer" element={<ResetPasswordPage />} />
    <Route element={<ProtectedRoute />}><Route path="/app" element={<Layout />}>
      <Route index element={<DashboardPage />} />
      <Route element={<ProtectedRoute roles={['mentorado', 'admin']} />}><Route path="mentores" element={<MentoresPage />} /></Route>
      <Route element={<ProtectedRoute roles={['mentor', 'mentorado']} />}><Route path="calendario" element={<CalendarioPage />} /></Route>
      <Route element={<ProtectedRoute roles={['mentorado']} />}><Route path="reservar" element={<ReservarPage />} /></Route>
      <Route element={<ProtectedRoute roles={['mentor']} />}><Route path="tutorias" element={<TutoriasPage />} /></Route>
      <Route element={<ProtectedRoute roles={['mentor']} />}><Route path="disponibilidad" element={<AvailabilityPage />} /></Route>
      <Route path="citas" element={<AppointmentsPage />} />
      <Route path="citas/:id" element={<AppointmentDetailPage />} />
      <Route path="documentos" element={<DocumentsPage />} />
      <Route element={<ProtectedRoute roles={['admin']} />}><Route path="admin" element={<AdminPage />} /></Route>
    </Route></Route>
    <Route path="*" element={<Navigate to="/app" replace />} />
  </Routes></Suspense></AuthProvider></BrowserRouter>;
}
