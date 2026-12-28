import { apiClient } from './client';
import type {
  AdminStats,
  MenuItem,
  MenuItemInput,
  Order,
  Store,
  User,
} from './types';

// ---------- Stats ----------

export async function fetchStats(): Promise<AdminStats> {
  const { data } = await apiClient.get<{ data: AdminStats }>('/admin/stats');
  return data.data;
}

// ---------- Users ----------

export async function fetchUsers(params?: {
  role?: string;
  search?: string;
}): Promise<User[]> {
  const firstPage = await fetchUsersPage({ ...params, page: 1, limit: 50 });
  if (firstPage.pagination.pages < 2) return firstPage.data;
  const secondPage = await fetchUsersPage({ ...params, page: 2, limit: 50 });
  return [...firstPage.data, ...secondPage.data];
}

export interface PaginatedUsers {
  data: User[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    pages: number;
  };
}

export async function fetchUsersPage(params?: {
  role?: string;
  search?: string;
  page?: number;
  limit?: number;
}): Promise<PaginatedUsers> {
  const { data } = await apiClient.get<PaginatedUsers>('/admin/users', {
    params,
  });
  return data;
}

export async function deleteUser(id: string): Promise<void> {
  await apiClient.delete(`/admin/users/${id}`);
}

export async function updateUserRole(
  id: string,
  role: string,
): Promise<User> {
  const { data } = await apiClient.patch<{ data: User }>(
    `/admin/users/${id}/role`,
    { role },
  );
  return data.data;
}

// ---------- Stores ----------

export async function fetchStores(params?: {
  type?: string;
  search?: string;
  limit?: number;
}): Promise<Store[]> {
  const { data } = await apiClient.get<{ data: Store[] }>('/admin/stores', {
    params,
  });
  return data.data;
}

export async function createStore(payload: {
  name: string;
  description?: string;
  image?: string;
  category?: string;
  type?: string;
  address?: string;
  phone?: string;
  lat?: number;
  lng?: number;
  deliveryFee?: number;
  deliveryTimeMin?: number;
  prepTimeAvg?: number;
  ownerId: string;
}): Promise<Store> {
  const { data } = await apiClient.post<{ data: Store }>(
    '/admin/stores',
    payload,
  );
  return data.data;
}

export async function updateStore(
  id: string,
  payload: Partial<Store>,
): Promise<Store> {
  const { data } = await apiClient.put<{ data: Store }>(
    `/admin/stores/${id}`,
    payload,
  );
  return data.data;
}

export async function deleteStore(id: string): Promise<void> {
  await apiClient.delete(`/admin/stores/${id}`);
}

// ---------- Items ----------

export async function fetchStoreItems(storeId: string): Promise<MenuItem[]> {
  const { data } = await apiClient.get<{ data: MenuItem[] }>(
    `/admin/stores/${storeId}/items`,
  );
  return data.data;
}

export async function createItem(payload: {
  storeId: string;
  name: string;
  description: string;
  price: number;
  image?: string;
  category?: string;
  isAvailable?: boolean;
}): Promise<MenuItem> {
  const { data } = await apiClient.post<{ data: MenuItem }>(
    '/admin/items',
    payload,
  );
  return data.data;
}

export async function fetchAdminStoreMenu(
  storeId: string,
): Promise<MenuItem[]> {
  const { data } = await apiClient.get<{ data: MenuItem[] }>(
    `/admin/stores/${encodeURIComponent(storeId)}/menu`,
  );
  return data.data;
}

export async function createAdminStoreMenuItem(
  storeId: string,
  payload: MenuItemInput,
): Promise<MenuItem> {
  const { data } = await apiClient.post<{ data: MenuItem }>(
    `/admin/stores/${encodeURIComponent(storeId)}/menu`,
    payload,
  );
  return data.data;
}

export async function updateAdminStoreMenuItem(
  storeId: string,
  itemId: string,
  payload: MenuItemInput,
): Promise<MenuItem> {
  const { data } = await apiClient.put<{ data: MenuItem }>(
    `/admin/stores/${encodeURIComponent(storeId)}/menu/${encodeURIComponent(itemId)}`,
    payload,
  );
  return data.data;
}

export async function deleteAdminStoreMenuItem(
  storeId: string,
  itemId: string,
): Promise<void> {
  await apiClient.delete(
    `/admin/stores/${encodeURIComponent(storeId)}/menu/${encodeURIComponent(itemId)}`,
  );
}

// ---------- Orders ----------

export async function fetchOrders(params?: {
  status?: string;
}): Promise<Order[]> {
  const firstPage = await fetchOrdersPage({ ...params, page: 1, limit: 50 });
  const remainingPages = await Promise.all(
    Array.from(
      { length: Math.min(3, Math.max(0, firstPage.pagination.pages - 1)) },
      (_, index) =>
        fetchOrdersPage({ ...params, page: index + 2, limit: 50 }),
    ),
  );
  return [
    ...firstPage.data,
    ...remainingPages.flatMap((result) => result.data),
  ];
}

export interface PaginatedOrders {
  data: Order[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    pages: number;
  };
}

export async function fetchOrdersPage(params?: {
  status?: string;
  page?: number;
  limit?: number;
}): Promise<PaginatedOrders> {
  const { data } = await apiClient.get<PaginatedOrders>('/admin/orders', {
    params,
  });
  return data;
}