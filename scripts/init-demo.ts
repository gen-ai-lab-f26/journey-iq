import { randomBytes } from 'node:crypto';
import { mkdirSync, mkdtempSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { demoDirectory, ensureDemoDoesNotExist, newDemoInvite, validateDemoDatabase } from '../backend/src/demo-files.ts';
import { openDatabase } from '../database/connection.ts';
import { seedFictionalWorkspace } from '../database/seed.ts';

const directory=demoDirectory();
ensureDemoDoesNotExist(directory);
mkdirSync(dirname(directory),{recursive:true,mode:0o700});
const temporary=mkdtempSync(join(dirname(directory),'.demo-setup-'));
const accounts=['mannat','teammate'].map(newDemoInvite);
const config={marker:randomBytes(24).toString('hex'),accounts:accounts.map(item=>item.account)};
const dbPath=join(temporary,'shared-demo.sqlite');
writeFileSync(dbPath,'',{flag:'wx',mode:0o600});
const db=openDatabase(dbPath);
try {
  seedFictionalWorkspace(db);
  db.exec('CREATE TABLE demo_database_guard (marker TEXT NOT NULL PRIMARY KEY) STRICT;');
  db.prepare('INSERT INTO demo_database_guard(marker) VALUES (?)').run(config.marker);
  validateDemoDatabase(db,config);
  db.prepare('UPDATE workspaces SET name=?,team_mode=1 WHERE id=?').run('JourneyIQ Team Workspace','fictional-demo');
} finally {db.close();}
writeFileSync(join(temporary,'accounts.json'),JSON.stringify(config),{mode:0o600,flag:'wx'});
writeFileSync(join(temporary,'access.txt'),'Run npm run demo:links once the HTTPS tunnel origin is known.\n',{mode:0o600,flag:'wx'});
ensureDemoDoesNotExist(directory);
renameSync(temporary,directory);
console.log('Fictional demo workspace and two accounts created.');
console.log(`Private access instructions: ${join(directory,'access.txt')}`);
