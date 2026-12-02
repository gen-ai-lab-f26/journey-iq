import { readFileSync } from 'node:fs';
import type { DatabaseSync } from 'node:sqlite';

export function seedFictionalWorkspace(database: DatabaseSync) {
  database.exec('BEGIN IMMEDIATE');
  try {
    const workspace = database.prepare('SELECT is_fictional FROM workspaces WHERE id = ?').get('fictional-demo');
    if (workspace && workspace.is_fictional !== 1) {
      throw new Error('Fictional workspace ID is already in use.');
    }
    if (!workspace) {
      database.exec(readFileSync(new URL('./fictional-sample.sql', import.meta.url), 'utf8'));
    }
    database.exec('COMMIT');
    return !workspace;
  } catch (error) {
    database.exec('ROLLBACK');
    throw error;
  }
}
