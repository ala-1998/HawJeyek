import { apiClient } from './client';

interface PromotionStore {
  _id?: string;
  name?: string;
}

interface PromotionResponse {
  success: boolean;
  data: Array<{
    _id?: string;
    id?: string;
    storeId?: string | PromotionStore;
    title?: string;
    subtitle?: string;
    imageUrl?: string;
    discountLabel?: string;
  }>;
}

interface PromotionStoreIdsResponse {
  success: boolean;
  data: string[];
}

export interface Promotion {
  id: string;
  storeId: string;
  storeName: string;
  title: string;
  subtitle: string;
  imageUrl: string;
  discountLabel: string;
}

function mapPromotions(promotions: PromotionResponse['data']): Promotion[] {
  return promotions.map((promotion) => {
    const store =
      typeof promotion.storeId === 'object' ? promotion.storeId : undefined;

    return {
      id: promotion._id ?? promotion.id ?? '',
      storeId:
        typeof promotion.storeId === 'string'
          ? promotion.storeId
          : (store?._id ?? ''),
      storeName: store?.name ?? '',
      title: promotion.title ?? '',
      subtitle: promotion.subtitle ?? '',
      imageUrl: promotion.imageUrl ?? '',
      discountLabel: promotion.discountLabel ?? '',
    };
  });
}

export async function fetchActivePromotions(): Promise<Promotion[]> {
  const { data } =
    await apiClient.get<PromotionResponse>('/promotions/active');
  return mapPromotions(data.data);
}

export async function fetchStorePromotions(
  storeId: string,
): Promise<Promotion[]> {
  const { data } = await apiClient.get<PromotionResponse>(
    `/promotions/store/${storeId}`,
  );
  return mapPromotions(data.data);
}

export async function fetchStoresWithActivePromotions(): Promise<Set<string>> {
  const { data } = await apiClient.get<PromotionStoreIdsResponse>(
    '/promotions/stores-with-promo',
  );
  return new Set(data.data);
}
