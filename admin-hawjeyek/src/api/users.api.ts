import { apiClient } from './client';
import type { Store, User } from './types';

export interface AdminMerchant {
  user: User;
  store: Store | null;
}

export interface CreateMerchantInput {
  name: string;
  email: string;
  phone: string;
  password: string;
  store: {
    name: string;
    description: string;
    category: string;
    type: Store['type'];
    deliveryFee: number;
    address: string;
    lat: number;
    lng: number;
    image: string;
  };
}

export interface CreateCourierInput {
  name: string;
  email: string;
  phone: string;
  password: string;
  avatar: string;
}

interface ApiResponse<T> {
  success: boolean;
  data: T;
}

export async function fetchAdminMerchants(): Promise<AdminMerchant[]> {
  const { data } = await apiClient.get<ApiResponse<AdminMerchant[]>>(
    '/admin/merchants',
  );
  return data.data;
}

export async function createAdminMerchant(
  input: CreateMerchantInput,
): Promise<AdminMerchant> {
  const { data } = await apiClient.post<{
    success: boolean;
    user: User;
    store: Store;
  }>('/admin/merchants', input);
  return { user: data.user, store: data.store };
}

export async function fetchAdminCouriers(): Promise<User[]> {
  const { data } = await apiClient.get<ApiResponse<User[]>>('/admin/couriers');
  return data.data;
}

export async function createAdminCourier(
  input: CreateCourierInput,
): Promise<User> {
  const { data } = await apiClient.post<{ success: boolean; user: User }>(
    '/admin/couriers',
    input,
  );
  return data.user;
}

export async function resetUserPassword(
  userId: string,
  newPassword: string,
): Promise<void> {
  await apiClient.patch(
    `/admin/users/${encodeURIComponent(userId)}/reset-password`,
    { newPassword },
  );
}

export async function updateUserSize(
  userId: string,
  size: 'S' | 'M' | 'L' | 'XL' | 'XXL',
): Promise<User> {
  const { data } = await apiClient.patch<{ success: boolean; data: User }>(
    `/admin/users/${encodeURIComponent(userId)}/size`,
    { size },
  );
  return data.data;
}
