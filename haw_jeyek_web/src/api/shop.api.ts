import { apiClient } from './client';

export type ShopType =
  | 'all'
  | 'supermarket'
  | 'pharmacy'
  | 'bakery'
  | 'greengrocer'
  | 'shop';

export interface Shop {
  _id: string;
  name: string;
  description?: string;
  image?: string;
  category?: string;
  type: Exclude<ShopType, 'all'>;
  rating?: number;
  ratingAvg?: number;
  deliveryFee?: number;
  deliveryTimeMin?: number;
  address?: string;
  location?: {
    coordinates?: number[];
  };
  isOpen?: boolean;
}

interface ShopsResponse {
  success: boolean;
  count: number;
  data: Shop[];
}

export async function fetchShops(
  filters: { type?: ShopType; search?: string } = {},
): Promise<Shop[]> {
  const { data } = await apiClient.get<ShopsResponse>('/shops', {
    params: {
      type: filters.type && filters.type !== 'all' ? filters.type : undefined,
      search: filters.search?.trim() || undefined,
    },
  });
  return data.data;
}
