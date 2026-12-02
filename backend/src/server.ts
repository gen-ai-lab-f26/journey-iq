import { openDatabase } from '../../database/connection.ts';
import { localHost } from '../../shared/ports.ts';
import { createApp } from './app.ts';
import { readConfig } from './config.ts';

const { port, databasePath } = readConfig();
const database = openDatabase(databasePath);
const server = createApp(database).listen(port, localHost, () => {
  console.log(`JourneyIQ API listening at http://${localHost}:${port}`);
});
server.once('close', () => database.close());

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => server.close());
}
