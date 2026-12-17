import { apiClient } from './client';
import type { AuthUser } from '../store/auth.store';

export async function updateMyAvatar(avatar: string): Promise<AuthUser> {
  const { data } = await apiClient.patch<{ success: boolean; user: AuthUser }>(
    '/users/me/avatar',
    { avatar },
  );
  return data.user;
}

export async function updateMyPhone(phone: string): Promise<AuthUser> {
  const { data } = await apiClient.patch<{ success: boolean; user: AuthUser }>(
    '/users/me/phone',
    { phone },
  );
  return data.user;
}
