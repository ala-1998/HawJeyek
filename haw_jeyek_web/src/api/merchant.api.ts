import { apiClient } from './client';

export interface MerchantStore {
  _id: string;
  name: string;
  image?: string;
  category?: string;
  address?: string;
  isOpen: boolean;
}

export interface MerchantStats {
  revenueToday: number;
  ordersToday: number;
  revenueWeek: number;
  ordersWeek: number;
  revenueMonth: number;
  ordersMonth: number;
  avgOrderValue: number;
  topItems: Array<{
    name: string;
    quantity: number;
    revenue: number;
  }>;
}

export interface MerchantMenuItem {
  _id: string;
  name: string;
  description: string;
  price: number;
  image?: string;
  category: string;
  isAvailable: boolean;
  options: MerchantOptionGroup[];
}

export interface MerchantOptionGroup {
  name: string;
  required: boolean;
  multiSelect: boolean;
  minSelectable: number;
  maxSelectable: number;
  choices: MerchantOptionChoice[];
}

export interface MerchantOptionChoice {
  name: string;
  price: number;
  isActive: boolean;
}

export interface MerchantMenuItemInput {
  name: string;
  description: string;
  price: number;
  image: string;
  category: string;
  isAvailable: boolean;
  options: MerchantOptionGroup[];
}

export interface MerchantOrder {
  _id: string;
  reference: string;
  status: string;
  canCancel: boolean;
  subtotal: number;
  deliveryFee: number;
  total: number;
  prepTimeMinutes?: number;
  createdAt: string;
  items: Array<{
    name: string;
    quantity: number;
    totalPrice: number;
  }>;
  customerId?: {
    name?: string;
    phone?: string;
  } | null;
  courierId?: {
    name?: string;
    phone?: string;
    avatar?: string;
  } | null;
  deliveryAddress?: {
    address?: string;
  };
  storeId?: {
    _id?: string;
    name?: string;
  } | null;
}

interface ApiResponse<T> {
  success: boolean;
  data: T;
}

export async function fetchMerchantStores(): Promise<MerchantStore[]> {
  const { data } =
    await apiClient.get<ApiResponse<MerchantStore[]>>('/stores/mine');
  return data.data;
}

export async function fetchMerchantActiveOrders(): Promise<MerchantOrder[]> {
  const { data } = await apiClient.get<ApiResponse<MerchantOrder[]>>(
    '/orders',
    { params: { status: 'active' } },
  );
  return data.data;
}

export async function fetchMerchantMenu(
  storeId: string,
): Promise<MerchantMenuItem[]> {
  const { data } = await apiClient.get<ApiResponse<MerchantMenuItem[]>>(
    `/menu/store/${storeId}`,
  );
  return data.data;
}

export async function fetchMerchantStats(): Promise<MerchantStats> {
  const { data } =
    await apiClient.get<ApiResponse<MerchantStats>>('/merchant/stats');
  return data.data;
}

export async function toggleMerchantStoresOpen(isOpen: boolean): Promise<void> {
  await apiClient.patch('/stores/toggle-all', { isOpen });
}

export async function createMerchantMenuItem(
  storeId: string,
  item: MerchantMenuItemInput,
): Promise<MerchantMenuItem> {
  const { data } = await apiClient.post<ApiResponse<MerchantMenuItem>>(
    '/menu',
    { ...item, storeId },
  );
  return data.data;
}

export async function updateMerchantMenuItem(
  itemId: string,
  item: MerchantMenuItemInput,
): Promise<MerchantMenuItem> {
  const { data } = await apiClient.put<ApiResponse<MerchantMenuItem>>(
    `/menu/${itemId}`,
    item,
  );
  return data.data;
}

export async function deleteMerchantMenuItem(itemId: string): Promise<void> {
  await apiClient.delete(`/menu/${itemId}`);
}

export async function toggleMerchantMenuItemAvailability(
  itemId: string,
  isAvailable: boolean,
): Promise<void> {
  await apiClient.patch(`/menu/${itemId}/availability`, { isAvailable });
}

export async function acceptMerchantOrder(
  orderId: string,
  prepTimeMinutes: number,
): Promise<void> {
  await apiClient.patch(`/orders/${orderId}/merchant-accept`, {
    prepTimeMinutes,
  });
}

export async function cancelMerchantOrder(
  orderId: string,
  cancelReason?: string,
): Promise<void> {
  await apiClient.patch(`/orders/${orderId}/merchant-cancel`, {
    cancelReason,
  });
}
