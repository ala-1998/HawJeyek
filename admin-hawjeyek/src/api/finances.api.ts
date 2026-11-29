import { apiClient } from './client';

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
  totalEarnings: number;
}

export interface AdminFinances {
  stores: StoreFinance[];
  couriers: CourierFinance[];
}

export async function fetchFinances(): Promise<AdminFinances> {
  const { data } = await apiClient.get<{ data: AdminFinances }>('/admin/finances');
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
