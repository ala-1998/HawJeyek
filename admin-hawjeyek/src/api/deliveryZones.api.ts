import { apiClient } from './client';

export interface DeliveryZone {
  _id: string;
  name: string;
  lat: number;
  lng: number;
  radiusKm: number;
  price: number;
  isActive: boolean;
}

export interface PricingConfig {
  referenceLat: number;
  referenceLng: number;
  kelibiaCenterRadiusKm: number;
  kelibiaExtendedRadiusKm: number;
  kelibiaCenterPrice: number;
  kelibiaExtendedPrice: number;
  maxDistanceKm: number;
  alertPhone: string;
  currency: string;
}

export interface AdminFinanceCourier {
  _id: string;
  name: string;
  avatar?: string;
  pendingEarnings: number;
  totalPaidEarnings: number;
}

export interface AdminFinances {
  totalDeliveryFeesCollected: number;
  totalCommissions: number;
  couriers: AdminFinanceCourier[];
}

interface ApiResponse<T> {
  success: boolean;
  data: T;
}

export async function fetchAdminFinances(): Promise<AdminFinances> {
  const { data } = await apiClient.get<ApiResponse<AdminFinances>>(
    '/admin/finances',
  );
  return data.data;
}

export async function updateRestaurantCommission(
  restaurantId: string,
  commissionPercent: number,
): Promise<void> {
  await apiClient.patch(
    `/admin/restaurants/${encodeURIComponent(restaurantId)}/commission`,
    { commissionPercent },
  );
}

export async function payCourier(
  courierId: string,
  amount: number,
): Promise<void> {
  await apiClient.post(
    `/admin/couriers/${encodeURIComponent(courierId)}/pay`,
    { amount },
  );
}

export async function resetCourier(courierId: string): Promise<void> {
  await apiClient.post(
    `/admin/couriers/${encodeURIComponent(courierId)}/reset`,
  );
}

export async function fetchDeliveryZones(): Promise<DeliveryZone[]> {
  const { data } = await apiClient.get<ApiResponse<DeliveryZone[]>>(
    '/admin/delivery-zones',
  );
  return data.data;
}

export async function createDeliveryZone(
  input: Omit<DeliveryZone, '_id'>,
): Promise<DeliveryZone> {
  const { data } = await apiClient.post<ApiResponse<DeliveryZone>>(
    '/admin/delivery-zones',
    input,
  );
  return data.data;
}

export async function updateDeliveryZone(
  id: string,
  input: Omit<DeliveryZone, '_id'>,
): Promise<DeliveryZone> {
  const { data } = await apiClient.put<ApiResponse<DeliveryZone>>(
    `/admin/delivery-zones/${encodeURIComponent(id)}`,
    input,
  );
  return data.data;
}

export async function deleteDeliveryZone(id: string): Promise<void> {
  await apiClient.delete(`/admin/delivery-zones/${encodeURIComponent(id)}`);
}

export async function fetchPricingConfig(): Promise<PricingConfig> {
  const { data } = await apiClient.get<ApiResponse<PricingConfig>>(
    '/admin/pricing-config',
  );
  return data.data;
}

export async function updatePricingConfig(
  input: PricingConfig,
): Promise<PricingConfig> {
  const { data } = await apiClient.put<ApiResponse<PricingConfig>>(
    '/admin/pricing-config',
    input,
  );
  return data.data;
}
