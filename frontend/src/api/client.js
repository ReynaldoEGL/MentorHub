import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:4000/api',
  timeout: 20000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('mentorhub_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export function getApiError(error) {
  return error?.response?.data?.message || error?.message || 'No fue posible completar la solicitud.';
}

export const getApiErrorCode = (error) => error?.response?.data?.code;

export default api;
