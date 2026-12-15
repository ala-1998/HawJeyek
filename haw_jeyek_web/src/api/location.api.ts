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

export interface DeliveryPriceEstimate {
  distanceKm: number;
  zoneName: string | null;
  price: number | null;
  currency: string;
  isOverLimit: boolean;
  phone?: string;
  message?: string;
}

interface ApiResponse<T> {
  success: boolean;
  data: T;
}

export async function fetchDeliveryZones(): Promise<DeliveryZone[]> {
  const { data } = await apiClient.get<ApiResponse<DeliveryZone[]>>(
    '/location/zones',
  );
  return data.data;
}

export async function estimateOnDemandDeliveryPrice(input: {
  pickup: { lat: number; lng: number };
  dropoff: { lat: number; lng: number };
}): Promise<DeliveryPriceEstimate> {
  const { data } = await apiClient.post<ApiResponse<DeliveryPriceEstimate>>(
    '/on-demand/estimate-price',
    input,
  );
  return data.data;
}
