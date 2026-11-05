import { apiClient } from './client';
import type { User } from './types';

export interface LoginResponse {
  token: string;
  user: User;
}

export async function login(
  email: string,
  password: string,
): Promise<LoginResponse> {
  const { data } = await apiClient.post<LoginResponse>('/auth/login', {
    email,
    password,
  });

  // Vérifie que c'est bien un admin
  if (data.user.role !== 'admin') {
    throw new Error('Accès réservé aux administrateurs.');
  }

  return data;
}

export async function me(): Promise<User> {
  const { data } = await apiClient.get<{ user: User }>('/auth/me');
  return data.user;
}