import axios from 'axios';

const configuredApiUrl = import.meta.env.VITE_API_URL?.trim();
if (!configuredApiUrl) {
  throw new Error('VITE_API_URL must be set for the selected Vite mode.');
}

export const API_BASE_URL = configuredApiUrl.replace(/\/+$/, '');

export const apiClient = axios.create({
  baseURL: `${API_BASE_URL}/api`,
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
