export interface ApiResponseBody<T> {
  success: boolean;
  data: T | null;
  message: string | null;
}

export interface ApiResponseResult<T> {
  status: number;
  body: ApiResponseBody<T>;
}

export function success<T>(data: T): ApiResponseResult<T> {
  return {
    status: 200,
    body: { success: true, data, message: null },
  };
}

export function error(
  message: string,
  status: number,
): ApiResponseResult<never> {
  return {
    status,
    body: { success: false, data: null, message },
  };
}
