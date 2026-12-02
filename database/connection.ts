import { mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const migrationsDirectory = new URL('./migrations/', import.meta.url);

export function openDatabase(path: string) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const database = new DatabaseSync(path, { enableForeignKeyConstraints: true });
  try {
    database.exec('PRAGMA busy_timeout = 5000; BEGIN IMMEDIATE;');
    database.exec(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version TEXT PRIMARY KEY,
        applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      ) STRICT;
    `);
    const seen = database.prepare('SELECT version FROM schema_migrations WHERE version = ?');
    const record = database.prepare('INSERT INTO schema_migrations(version) VALUES (?)');
    for (const file of readdirSync(migrationsDirectory).filter(name => /^\d{3}-.+\.sql$/.test(name)).sort()) {
      const version = file.slice(0, 3);
      if (seen.get(version)) continue;
      database.exec(readFileSync(new URL(file, migrationsDirectory), 'utf8'));
      record.run(version);
    }
    database.exec('COMMIT');
    return database;
  } catch (error) {
    database.close();
    throw error;
  }
}
