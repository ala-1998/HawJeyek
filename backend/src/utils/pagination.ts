export interface PaginationParams {
  page: number;
  limit: number;
}

export interface PaginationMetadata extends PaginationParams {
  total: number;
  pages: number;
}

function positiveInteger(value: unknown): number | undefined {
  if (typeof value !== 'string' || !/^\d+$/.test(value)) return undefined;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : undefined;
}

export function parsePagination(
  pageValue: unknown,
  limitValue: unknown,
): PaginationParams {
  const page = positiveInteger(pageValue) ?? 1;
  const requestedLimit = positiveInteger(limitValue) ?? 20;

  return { page, limit: Math.min(requestedLimit, 50) };
}

export function createPaginationMetadata(
  page: number,
  limit: number,
  total: number,
): PaginationMetadata {
  return {
    page,
    limit,
    total,
    pages: Math.ceil(total / limit),
  };
}
