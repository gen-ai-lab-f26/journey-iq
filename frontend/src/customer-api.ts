import type { ApiResponse } from '../../shared/api.ts';

export async function crmApi<T>(resource: 'customers' | 'offerings', path: string, method = 'GET', body?: unknown, signal?: AbortSignal): Promise<T> {
  const response = await fetch('/api/' + resource + path, {
    method, signal,
    ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  });
  const result = await response.json() as ApiResponse<T>;
  if (!result.ok) throw new Error(result.error.message);
  if (!response.ok) throw new Error('Could not complete this request.');
  return result.data;
}

export function customerApi<T>(path: string, method = 'GET', body?: unknown, signal?: AbortSignal): Promise<T> {
  return crmApi('customers', path, method, body, signal);
}

export function message(error: unknown) {
  return error instanceof Error ? error.message : 'Could not complete the request.';
}
