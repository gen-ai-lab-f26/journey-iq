import type { ApiResponse } from '../../shared/api.ts';

export async function customerApi<T>(path: string, method = 'GET', body?: unknown, signal?: AbortSignal): Promise<T> {
  const response = await fetch('/api/customers' + path, {
    method, signal,
    ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  });
  const result = await response.json() as ApiResponse<T>;
  if (!result.ok) throw new Error(result.error.message);
  if (!response.ok) throw new Error('Could not complete customer request.');
  return result.data;
}

export function message(error: unknown) {
  return error instanceof Error ? error.message : 'Could not complete the request.';
}
