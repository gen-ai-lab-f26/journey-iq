import { resolve } from 'node:path';
import { parseApiPort } from '../../shared/ports.ts';

export function readConfig(env = process.env) {
  return {
    port: parseApiPort(env.API_PORT),
    databasePath: resolve(env.DB_PATH || 'private-data/journeyiq.sqlite'),
  };
}
