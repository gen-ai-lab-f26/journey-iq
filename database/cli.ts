import { readConfig } from '../backend/src/config.ts';
import { openDatabase } from './connection.ts';
import { seedFictionalWorkspace } from './seed.ts';

const command = process.argv[2];
if (command !== 'init' && command !== 'seed') {
  throw new Error('Use db:init or db:seed.');
}
const database = openDatabase(readConfig().databasePath);
try {
  if (command === 'init') {
    console.log('SQLite schema initialized.');
  } else {
    console.log(seedFictionalWorkspace(database)
      ? 'Fictional demo workspace loaded.'
      : 'Fictional demo workspace already exists.');
  }
} finally {
  database.close();
}
