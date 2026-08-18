import axios from 'axios';

// In local dev, Vite proxies /api to localhost:4000 (see vite.config.js), so the
// relative path works with no configuration. In production, set VITE_API_URL at
// build time to your deployed backend's API base (e.g. https://api.yourapp.com/api).
const API_BASE = import.meta.env.VITE_API_URL || '/api';
const api = axios.create({ baseURL: API_BASE });

// Resolves a backend-relative asset path (e.g. an invoice PDF at "/uploads/x.pdf")
// to a fully-qualified URL. In dev this stays relative (same-origin proxy handles
// it); in production, frontend and backend are usually on different domains, so
// the origin has to be made explicit.
export function assetUrl(path) {
  if (!path) return path;
  const origin = API_BASE.replace(/\/api\/?$/, '');
  return origin ? `${origin}${path}` : path;
}

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('pravas_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401) {
      localStorage.removeItem('pravas_token');
      localStorage.removeItem('pravas_user');
      if (!location.pathname.startsWith('/login')) location.href = '/login';
    }
    return Promise.reject(err);
  }
);

export default api;
