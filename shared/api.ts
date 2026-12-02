export type HealthData = { status: 'ok'; database: 'connected' };

export type ApiResponse<T> =
  | { ok: true; data: T }
  | { ok: false; error: { code: string; message: string } };

export function isHealthyResponse(value: unknown): value is { ok: true; data: HealthData } {
  if (!value || typeof value !== 'object' || !('ok' in value) || value.ok !== true || !('data' in value)) {
    return false;
  }
  const data = value.data;
  return !!data && typeof data === 'object'
    && 'status' in data && data.status === 'ok'
    && 'database' in data && data.database === 'connected';
}
