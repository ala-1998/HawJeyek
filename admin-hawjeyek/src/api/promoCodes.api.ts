import { apiClient } from './client';

export type PromoCodeType = 'percent' | 'fixed';

export interface PromoCode {
  _id: string;
  code: string;
  type: PromoCodeType;
  discountValue: number;
  minOrderAmount: number;
  expiresAt: string;
  isActive: boolean;
  createdAt: string;
}

export interface PromoCodeInput {
  code: string;
  type: PromoCodeType;
  discountValue: number;
  minOrderAmount: number;
  expiresAt: string;
}

export async function fetchPromoCodes(): Promise<PromoCode[]> {
  const { data } = await apiClient.get<{ data: PromoCode[] }>(
    '/admin/promo-codes',
  );
  return data.data;
}

export async function createPromoCode(
  payload: PromoCodeInput,
): Promise<PromoCode> {
  const { data } = await apiClient.post<{ data: PromoCode }>(
    '/admin/promo-codes',
    payload,
  );
  return data.data;
}

export async function deactivatePromoCode(id: string): Promise<PromoCode> {
  const { data } = await apiClient.patch<{ data: PromoCode }>(
    `/admin/promo-codes/${id}/deactivate`,
  );
  return data.data;
}
