import { apiClient } from './client';
import type { AuthUser } from '../store/auth.store';

interface LoginResponse {
  token: string;
  user: AuthUser;
}

export interface RegisterPayload {
  name: string;
  email: string;
  phone: string;
  password: string;
}

interface RegisterResponse {
  token: string;
  user: AuthUser;
}

export async function login(
  email: string,
  password: string,
): Promise<LoginResponse> {
  const { data } = await apiClient.post<LoginResponse>('/auth/login', {
    email,
    password,
  });

  return data;
}

export async function googleLogin(idToken: string): Promise<LoginResponse> {
  const { data } = await apiClient.post<LoginResponse>('/auth/google', {
    idToken,
  });
  return data;
}

export async function facebookAuth(idToken: string): Promise<LoginResponse> {
  const { data } = await apiClient.post<LoginResponse>('/auth/facebook', {
    idToken,
  });
  return data;
}

export async function register(
  payload: RegisterPayload,
): Promise<RegisterResponse> {
  const { data } = await apiClient.post<RegisterResponse>(
    '/auth/register',
    payload,
  );
  return data;
}
