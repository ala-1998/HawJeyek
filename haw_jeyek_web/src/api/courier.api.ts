import { apiClient } from './client';
import type { CourierLocationUpdate, OrderSocket } from './socket';

export interface CourierStats {
  isAvailable: boolean;
  currentOrderId: string | null;
  activeOrderIds: string[];
  maxActiveOrders: number;
  activeCount: number;
  ratingAvg: number;
  ratingCount: number;
  earningsToday: number;
  deliveriesToday: number;
  totalDeliveries: number;
  pendingEarnings: number;
  totalPaidEarnings: number;
}

export interface CourierEarningsHistoryItem {
  id: string;
  reference: string;
  type: 'order' | 'on_demand';
  description: string;
  amount: number;
  deliveredAt: string;
}

export interface CourierEarnings {
  pendingEarnings: number;
  totalPaidEarnings: number;
  history: CourierEarningsHistoryItem[];
}

export interface CourierOffer {
  orderId: string;
  reference: string;
  storeName: string;
  storeAddress: string;
  storeLat: number;
  storeLng: number;
  storeType?: string;
  customerName: string;
  customerAddress: string;
  customerLat: number;
  customerLng: number;
  itemsCount: number;
  subtotal: number;
  deliveryFee: number;
  total: number;
  etaMinutes: number;
  expiresAt: number;
}

export interface CourierOrder {
  _id: string;
  reference: string;
  status: string;
  total: number;
  deliveryFee: number;
  etaMinutes: number;
  deliveryAddress: {
    address: string;
    lat: number;
    lng: number;
  };
  storeId: {
    name: string;
    address: string;
    phone?: string;
    type?: string;
    ownerId?: string | null;
    location?: {
      type?: string;
      coordinates?: number[];
    };
  };
  customerId: {
    name: string;
    phone?: string;
    avatar?: string;
  };
  prepTimeMinutes?: number;
  readyAt?: string;
  items: Array<{
    name: string;
    quantity: number;
  }>;
}

export interface OnDemandAddress {
  label?: string;
  address: string;
  lat: number;
  lng: number;
}

export interface CourierOnDemandDelivery {
  _id: string;
  reference: string;
  description: string;
  pickupAddress: OnDemandAddress;
  dropoffAddress: OnDemandAddress;
  status: string;
  deliveryPrice?: number;
  deliveryZoneName?: string;
  pricingDistanceKm?: number;
  distanceKm?: number;
  courierDistanceKm?: number;
  createdAt: string;
}

export interface CourierOnDemandAssignment extends CourierOnDemandDelivery {
  customerId: {
    name: string;
    phone?: string;
    avatar?: string;
  };
  finalPrice?: number;
  etaMinutes?: number;
  distanceKm?: number;
}

export type CourierHistoryPeriod = 'today' | 'week' | 'month';

export interface CourierHistoryDelivery {
  id: string;
  reference: string;
  type: 'order' | 'on_demand';
  storeName: string;
  storeImage: string;
  customerName: string;
  deliveryFee: number;
  total: number;
  deliveredAt: string;
  address: string;
  description?: string;
  pickupAddress?: string;
  dropoffAddress?: string;
}

export interface CourierHistory {
  period: CourierHistoryPeriod;
  count: number;
  totalEarnings: number;
  deliveries: CourierHistoryDelivery[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    pages: number;
  };
}

interface ApiResponse<T> {
  success: boolean;
  data: T;
}

export async function fetchCourierStats(): Promise<CourierStats> {
  const { data } =
    await apiClient.get<ApiResponse<CourierStats>>('/courier/stats');
  return data.data;
}

export async function fetchCourierEarnings(): Promise<CourierEarnings> {
  const { data } =
    await apiClient.get<ApiResponse<CourierEarnings>>('/courier/earnings');
  return data.data;
}

export async function fetchActiveCourierOrder(): Promise<CourierOrder | null> {
  const { data } = await apiClient.get<ApiResponse<CourierOrder | null>>(
    '/courier/active-order',
  );
  return data.data;
}

export async function fetchActiveCourierOrders(): Promise<CourierOrder[]> {
  const { data } = await apiClient.get<ApiResponse<CourierOrder[]>>(
    '/courier/active-orders',
  );
  return data.data;
}

export async function fetchPendingCourierOffer(): Promise<CourierOffer | null> {
  const { data } = await apiClient.get<ApiResponse<CourierOffer | null>>(
    '/courier/pending-offers',
  );
  return data.data;
}

export async function fetchAvailableOnDemandDeliveries(): Promise<
  CourierOnDemandDelivery[]
> {
  const { data } = await apiClient.get<
    ApiResponse<CourierOnDemandDelivery[]>
  >('/on-demand-deliveries/available');
  return data.data;
}

export async function fetchActiveCourierOnDemandDelivery(): Promise<
  CourierOnDemandAssignment | null
> {
  const { data } = await apiClient.get<
    ApiResponse<CourierOnDemandAssignment[]>
  >('/on-demand-deliveries/assignments');
  return data.data[0] ?? null;
}

export async function fetchCourierHistory(
  period: CourierHistoryPeriod,
  page = 1,
  limit = 20,
): Promise<CourierHistory> {
  const { data } = await apiClient.get<{
    success: boolean;
    data: CourierHistoryDelivery[];
    summary: Omit<CourierHistory, 'deliveries' | 'pagination'>;
    pagination: CourierHistory['pagination'];
  }>(
    '/courier/history',
    { params: { period, page, limit } },
  );
  return {
    ...data.summary,
    deliveries: data.data,
    pagination: data.pagination,
  };
}

export async function setCourierAvailability(
  isAvailable: boolean,
  location?: { lat: number; lng: number },
): Promise<void> {
  await apiClient.patch('/courier/availability', {
    isAvailable,
    ...(location ? location : {}),
  });
}

export async function acceptCourierOrder(
  orderId: string,
  etaMinutes = 20,
): Promise<void> {
  if (!Number.isSafeInteger(etaMinutes) || etaMinutes < 1 || etaMinutes > 180) {
    throw new RangeError('Le temps estimé doit être compris entre 1 et 180 minutes.');
  }
  await apiClient.post(`/orders/${orderId}/accept`, { etaMinutes });
}

export async function rejectCourierOrder(orderId: string): Promise<void> {
  await apiClient.post(`/orders/${orderId}/reject`);
}

export async function submitCourierOffer(
  deliveryId: string,
  input: { amount: number; message?: string },
): Promise<void> {
  await apiClient.post(`/on-demand-deliveries/${deliveryId}/offers`, input);
}

export async function updateCourierOnDemandStatus(
  deliveryId: string,
  status: 'picked_up' | 'in_transit' | 'delivered',
  confirmationCode?: string,
): Promise<void> {
  await apiClient.patch(`/on-demand-deliveries/${deliveryId}/status`, {
    status,
    ...(confirmationCode ? { confirmationCode } : {}),
  });
}

export async function updateCourierOrderStatus(
  orderId: string,
  status: string,
): Promise<void> {
  await apiClient.patch(`/orders/${orderId}/status`, { status });
}

export function emitCourierLocationUpdate(
  socket: OrderSocket,
  position: CourierLocationUpdate,
): void {
  if (
    !Number.isFinite(position.lat) ||
    position.lat < -90 ||
    position.lat > 90 ||
    !Number.isFinite(position.lng) ||
    position.lng < -180 ||
    position.lng > 180 ||
    (position.heading !== undefined && !Number.isFinite(position.heading))
  ) {
    throw new RangeError('La position GPS du livreur est invalide.');
  }
  socket.emit('courier_location_update', position);
}
