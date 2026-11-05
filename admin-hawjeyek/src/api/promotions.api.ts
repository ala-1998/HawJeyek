import { apiClient } from './client';

export interface Promotion {
  _id: string;
  storeId:
    | string
    | { _id: string; name: string; image?: string; type?: string };
  title: string;
  subtitle?: string;
  imageUrl?: string;
  discountLabel?: string;
  startsAt?: string | null;
  endsAt?: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PromotionInput {
  storeId: string;
  title: string;
  subtitle?: string;
  imageUrl?: string;
  discountLabel?: string;
  startsAt?: string | null;
  endsAt?: string | null;
  isActive?: boolean;
}

export interface StoreOption {
  _id: string;
  name: string;
  type?: string;
  image?: string;
}

export const fetchPromotions = async (): Promise<Promotion[]> => {
  const res = await apiClient.get('/admin/promotions');
  return res.data.data;
};

export const createPromotion = async (
  data: PromotionInput,
): Promise<Promotion> => {
  const res = await apiClient.post('/admin/promotions', data);
  return res.data.data;
};

export const updatePromotion = async (
  id: string,
  data: Partial<PromotionInput>,
): Promise<Promotion> => {
  const res = await apiClient.patch(`/admin/promotions/${id}`, data);
  return res.data.data;
};

export const deletePromotion = async (id: string): Promise<void> => {
  await apiClient.delete(`/admin/promotions/${id}`);
};

// Charge les restaurants pour le dropdown
export const fetchRestaurants = async (): Promise<StoreOption[]> => {
  const res = await apiClient.get('/admin/stores');
  const stores = res.data.data ?? [];
  return stores.filter(
    (s: { type?: string }) => !s.type || s.type === 'restaurant',
  );
};