import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, renameSync, rmdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { atomic } from '../backend/src/customer-store.ts';
import { demoDirectory, newDemoInvite, readDemoFiles, validateDemoDatabase } from '../backend/src/demo-files.ts';
import { openDatabase } from '../database/connection.ts';

const directory=demoDirectory();
const {config,databasePath}=readDemoFiles(directory);
const existing = new DatabaseSync(databasePath,{readOnly:true});
try {validateDemoDatabase(existing,config);}
finally {existing.close();}

// Generate new credentials for the same accounts. Stop the shared server before running this command.
const accounts=config.accounts.map(account=>newDemoInvite(account.name));
const staging=mkdtempSync(join(directory,'.rotation-'));
writeFileSync(join(staging,'accounts.json'),JSON.stringify({
  marker:config.marker,accounts:accounts.map(item=>item.account),
}),{mode:0o600,flag:'wx'});
writeFileSync(join(staging,'access.txt'),'Run npm run demo:links once the HTTPS tunnel origin is known.\n',{mode:0o600,flag:'wx'});
const database=openDatabase(databasePath);
try {
  atomic(database,()=>{
    validateDemoDatabase(database,config);
    database.prepare('UPDATE workspaces SET name=?,team_mode=1 WHERE id=?').run('JourneyIQ Team Workspace','fictional-demo');
  });
} finally {database.close();}
renameSync(join(staging,'accounts.json'),join(directory,'accounts.json'));
renameSync(join(staging,'access.txt'),join(directory,'access.txt'));
rmdirSync(staging);
console.log('Team Workspace prepared and existing credentials invalidated for both existing accounts.');
console.log(`Private access instructions: ${join(directory,'access.txt')}`);
