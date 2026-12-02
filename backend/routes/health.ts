import { Router } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import type { ApiResponse, HealthData } from '../../shared/api.ts';
import { ApiError, validateEmptyRequest } from '../src/http.ts';

export function createHealthRouter(database: DatabaseSync) {
  const router = Router();
  router.get('/health', validateEmptyRequest, (_request, response) => {
    try {
      database.prepare('SELECT version FROM schema_migrations LIMIT 1').get();
    } catch {
      throw new ApiError(503, 'DATABASE_UNAVAILABLE', 'The database is unavailable.');
    }
    const body: ApiResponse<HealthData> = { ok: true, data: { status: 'ok', database: 'connected' } };
    response.json(body);
  });
  return router;
}
