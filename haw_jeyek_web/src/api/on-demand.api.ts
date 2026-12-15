import { apiClient } from './client';

export interface OnDemandAddressInput {
  label: string;
  address: string;
  lat: number;
  lng: number;
}

export type OnDemandDeliverySize = 'small' | 'medium' | 'large';

export interface CreateOnDemandDeliveryInput {
  description: string;
  pickupAddress: OnDemandAddressInput;
  dropoffAddress: OnDemandAddressInput;
  notes?: string;
  size?: OnDemandDeliverySize;
}

export interface CreatedOnDemandDelivery {
  _id: string;
  reference: string;
  description: string;
  status: string;
  pickupAddress: OnDemandAddressInput;
  dropoffAddress: OnDemandAddressInput;
  deliveryPrice?: number;
  deliveryZoneName?: string;
  pricingDistanceKm?: number;
  size?: OnDemandDeliverySize;
}

export interface OnDemandCourier {
  _id?: string;
  name?: string;
  phone?: string;
  ratingAvg?: number;
  ratingCount?: number;
  avatar?: string;
  image?: string;
}

export interface OnDemandStatusEvent {
  status: string;
  at: string;
  actorRole?: string;
  note?: string;
}

export interface OnDemandDeliveryRating {
  score: number;
  comment: string;
  ratedAt: string;
}

export interface OnDemandDelivery extends CreatedOnDemandDelivery {
  notes?: string;
  deliveryPrice?: number;
  deliveryZoneName?: string;
  pricingDistanceKm?: number;
  finalPrice?: number;
  distanceKm?: number;
  etaMinutes?: number;
  confirmationCode?: string;
  courierId?: string | OnDemandCourier | null;
  courierDistanceKm?: number;
  statusHistory?: OnDemandStatusEvent[];
  rating?: OnDemandDeliveryRating | null;
  createdAt: string;
  updatedAt?: string;
  cancellation?: {
    by: string;
    reason?: string;
    at?: string;
  };
}

export interface OnDemandOffer {
  _id: string;
  deliveryId: string;
  courierId: string | OnDemandCourier;
  courierName?: string;
  courierRating?: number;
  courierAvatar?: string;
  amount: number;
  message?: string;
  status: 'pending' | 'accepted' | 'rejected' | 'expired' | string;
  createdAt: string;
}

interface CreateOnDemandDeliveryResponse {
  success: boolean;
  data: {
    delivery: CreatedOnDemandDelivery;
  };
}

interface ApiResponse<T> {
  success: boolean;
  data: T;
}

export async function createOnDemandDelivery(
  input: CreateOnDemandDeliveryInput,
): Promise<CreatedOnDemandDelivery> {
  const { data } = await apiClient.post<CreateOnDemandDeliveryResponse>(
    '/on-demand-deliveries',
    input,
  );
  return data.data.delivery;
}

export async function fetchMyOnDemandDeliveries(): Promise<
  OnDemandDelivery[]
> {
  const { data } = await apiClient.get<ApiResponse<OnDemandDelivery[]>>(
    '/on-demand-deliveries/mine',
  );
  return data.data;
}

export async function fetchOnDemandDelivery(
  deliveryId: string,
): Promise<OnDemandDelivery> {
  const { data } = await apiClient.get<ApiResponse<OnDemandDelivery>>(
    `/on-demand-deliveries/${encodeURIComponent(deliveryId)}`,
  );
  return data.data;
}

export async function fetchOnDemandOffers(
  deliveryId: string,
): Promise<OnDemandOffer[]> {
  const { data } = await apiClient.get<ApiResponse<OnDemandOffer[]>>(
    `/on-demand-deliveries/${encodeURIComponent(deliveryId)}/offers`,
  );
  return data.data;
}

export async function acceptOnDemandOffer(
  deliveryId: string,
  offerId: string,
): Promise<void> {
  await apiClient.post(
    `/on-demand-deliveries/${encodeURIComponent(deliveryId)}/offers/${encodeURIComponent(offerId)}/accept`,
  );
}

export async function rejectOnDemandOffer(
  deliveryId: string,
  offerId: string,
): Promise<void> {
  await apiClient.post(
    `/on-demand-deliveries/${encodeURIComponent(deliveryId)}/offers/${encodeURIComponent(offerId)}/reject`,
  );
}

export async function cancelOnDemandDelivery(
  deliveryId: string,
  reason?: string,
): Promise<void> {
  await apiClient.post(
    `/on-demand-deliveries/${encodeURIComponent(deliveryId)}/cancel`,
    reason?.trim() ? { reason: reason.trim() } : {},
  );
}

export async function rateOnDemandDelivery(
  deliveryId: string,
  input: { score: number; comment?: string },
): Promise<OnDemandDeliveryRating> {
  const { data } = await apiClient.post<
    ApiResponse<{ rating: OnDemandDeliveryRating }>
  >(`/on-demand-deliveries/${encodeURIComponent(deliveryId)}/rating`, input);
  return data.data.rating;
}
