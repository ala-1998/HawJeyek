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

export async function updateMySize(
  size: 'S' | 'M' | 'L' | 'XL' | 'XXL',
): Promise<AuthUser> {
  const { data } = await apiClient.patch<{ success: boolean; user: AuthUser }>(
    '/users/me/size',
    { size },
  );
  return data.user;
}

export async function updateMyProfile(input: {
  name: string;
  email: string;
  phone: string;
  size?: 'S' | 'M' | 'L' | 'XL' | 'XXL';
}): Promise<AuthUser> {
  const { data } = await apiClient.patch<{ success: boolean; user: AuthUser }>(
    '/users/me/profile',
    input,
  );
  return data.user;
}

export interface NotificationDiagnosticUser {
  fcmTokens?: string[];
  fcmToken?: string | null;
}

export async function fetchNotificationDiagnosticUser(): Promise<NotificationDiagnosticUser> {
  const { data } = await apiClient.get<{
    success: boolean;
    user: NotificationDiagnosticUser;
  }>('/users/me');
  return data.user;
}
