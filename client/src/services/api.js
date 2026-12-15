import axios from 'axios';

const API_BASE = import.meta.env.VITE_API_URL || '/api';

const api = axios.create({
  baseURL: API_BASE,
  withCredentials: true,
  timeout: 20000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('ridenow_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (err) => {
    const message =
      err?.response?.data?.message ||
      err?.message ||
      'Network error. Please try again.';
    return Promise.reject(new Error(message));
  }
);

export function getUploadUrl(path) {
  if (!path) return '';
  if (path.startsWith('http')) return path;
  const origin = (import.meta.env.VITE_SOCKET_URL || '').replace(/\/$/, '');
  return `${origin}${path}`;
}

export default api;
