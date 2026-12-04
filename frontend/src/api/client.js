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

api.interceptors.response.use(response => response, error => {
  const token = localStorage.getItem('mentorhub_token');
  if (error.response?.status === 401 && token &&
      error.config?.headers?.Authorization === `Bearer ${token}` &&
      !error.config?.url?.startsWith('/auth/login')) {
    localStorage.removeItem('mentorhub_token');
    window.dispatchEvent(new Event('mentorhub-session-expired'));
  }
  return Promise.reject(error);
});

export function getApiError(error) {
  return error?.response?.data?.message || error?.message || 'No fue posible completar la solicitud.';
}

export const getApiErrorCode = (error) => error?.response?.data?.code;

export default api;

// Recupera las páginas de una consulta acotada, sin omitir resultados.
export async function fetchAllPages(path, key, params = {}, signal) {
  let page = 1;
  const items = [];
  while (true) {
    const { data } = await api.get(path, { params: { ...params, limit: 100, page }, signal });
    items.push(...data[key]);
    if (!data.pagination || page >= data.pagination.totalPages) break;
    page++;
  }
  return [...new Map(items.map(item => [item.id, item])).values()];
}
