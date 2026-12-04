import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import api, { getApiError } from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const [sessionError, setSessionError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const onExpired = () => { setUser(null); setSessionError(''); };
    window.addEventListener('mentorhub-session-expired', onExpired);
    return () => window.removeEventListener('mentorhub-session-expired', onExpired);
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    const token = localStorage.getItem('mentorhub_token');
    if (!token) { setLoading(false); return; }
    setLoading(true);
    setSessionError('');
    api.get('/auth/me', { signal: controller.signal })
      .then(({ data }) => { if (!controller.signal.aborted && token === localStorage.getItem('mentorhub_token')) setUser(data.user); })
      .catch(error => {
        if (controller.signal.aborted) return;
        if (error.response?.status === 401) { setUser(null); }
        else setSessionError(getApiError(error));
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [attempt]);
  const retry = () => setAttempt(value => value + 1);

  const login = async (credentials) => {
    const { data } = await api.post('/auth/login', credentials);
    localStorage.setItem('mentorhub_token', data.token);
    setSessionError('');
    setUser(data.user);
    return data.user;
  };

  const register = async (details) => {
    const { data } = await api.post('/auth/register', details);
    localStorage.setItem('mentorhub_token', data.token);
    setSessionError('');
    setUser(data.user);
    return data.user;
  };

  const logout = () => {
    localStorage.removeItem('mentorhub_token');
    setSessionError('');
    setUser(null);
  };

  const value = useMemo(() => ({ user, loading, sessionError, retry, login, register, logout, setUser }), [user, loading, sessionError]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth debe utilizarse dentro de AuthProvider.');
  return context;
}
