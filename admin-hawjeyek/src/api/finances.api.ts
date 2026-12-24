import { apiClient } from './client';
import type { Store, User } from './types';

export interface StoreFinance {
  storeId: string;
  storeName: string;
  orderCount: number;
  totalSales: number;
  commissionRate: number;
  adminShare: number;
  storeShare: number;
}

export interface CourierFinance {
  courierId: string;
  courierName: string;
  orderCount: number;
  pendingEarnings: number;
  totalPaidEarnings: number;
}

export interface AdminFinances {
  stores: StoreFinance[];
  couriers: CourierFinance[];
}

export interface RestaurantFinanceSummary {
  store: Pick<Store, '_id' | 'name' | 'commissionPercent'> & {
    ownerId: Pick<User, '_id' | 'name' | 'email'> | null;
  };
  summary: {
    orderCount: number;
    totalSubtotalMakla: number;
    totalCommissions: number;
    totalDeliveryFees: number;
    revenue: number;
  };
}

export interface RestaurantFinanceOrder {
  _id: string;
  reference: string;
  customerId: Pick<User, '_id' | 'name' | 'email'> | null;
  createdAt: string;
  subtotal: number;
  deliveryFee: number;
  commissionAmount: number;
  commissionPercentApplied: number;
  status: string;
}

export interface RestaurantOrdersPage {
  orders: RestaurantFinanceOrder[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    pages: number;
  };
}

export async function fetchFinances(): Promise<AdminFinances> {
  const { data } = await apiClient.get<{ data: AdminFinances }>('/admin/finances');
  return data.data;
}

export async function fetchRestaurantFinanceSummary(
  storeId: string,
): Promise<RestaurantFinanceSummary> {
  const { data } = await apiClient.get<{ data: RestaurantFinanceSummary }>(
    `/admin/stores/${encodeURIComponent(storeId)}/finance-summary`,
  );
  return data.data;
}

export async function fetchRestaurantOrders(
  storeId: string,
  page = 1,
  limit = 25,
): Promise<RestaurantOrdersPage> {
  const { data } = await apiClient.get<{ data: RestaurantOrdersPage }>(
    `/admin/stores/${encodeURIComponent(storeId)}/orders`,
    { params: { page, limit } },
  );
  return data.data;
}

export async function updateStoreCommission(
  storeId: string,
  commissionRate: number,
): Promise<void> {
  await apiClient.patch(`/admin/stores/${storeId}/commission`, {
    commissionRate,
  });
}

export async function payoutStore(storeId: string): Promise<void> {
  await apiClient.post(`/admin/finances/stores/${storeId}/payout`);
}

export async function payoutCourier(courierId: string): Promise<void> {
  await apiClient.post(`/admin/finances/couriers/${courierId}/payout`);
}
