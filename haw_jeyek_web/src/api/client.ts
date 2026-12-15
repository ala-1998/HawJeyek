import axios from 'axios';

const configuredApiUrl =
  import.meta.env.VITE_API_URL?.trim() ||
  (import.meta.env.DEV ? 'http://localhost:5000/api' : '');
if (!configuredApiUrl) {
  throw new Error('VITE_API_URL must be set for the selected Vite mode.');
}

const normalizedApiUrl = configuredApiUrl.replace(/\/+$/, '');
const apiUrlIncludesPath = /\/api$/i.test(normalizedApiUrl);
export const API_BASE_URL = apiUrlIncludesPath
  ? normalizedApiUrl.slice(0, -4)
  : normalizedApiUrl;
const apiBaseUrl = apiUrlIncludesPath
  ? normalizedApiUrl
  : `${normalizedApiUrl}/api`;

export const apiClient = axios.create({
  baseURL: apiBaseUrl,
  headers: {
    'Content-Type': 'application/json',
  },
});

apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem('client_token');

  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  return config;
});
