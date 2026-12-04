import { mkdtempSync, renameSync, rmdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { demoDirectory, demoPublicOrigin, newDemoInvite, readDemoFiles, validateDemoDatabase } from '../backend/src/demo-files.ts';

const publicOrigin=process.argv[2]?.replace(/\/$/, '') ?? '';
if (!demoPublicOrigin.test(publicOrigin)) throw new Error('Provide the current HTTPS trycloudflare.com origin.');
const directory=demoDirectory();
const {config,databasePath}=readDemoFiles(directory);
const db=new DatabaseSync(databasePath,{readOnly:true});
try {
  validateDemoDatabase(db,config);
  if(db.prepare("SELECT team_mode FROM workspaces WHERE id='fictional-demo'").get()?.team_mode!==1) {
    throw new Error('Create links only after preparing the Team Workspace.');
  }
} finally {db.close();}
const invites=config.accounts.map(account=>newDemoInvite(account.name));
const staging=mkdtempSync(join(directory,'.links-'));
writeFileSync(join(staging,'accounts.json'),JSON.stringify({
  marker:config.marker, publicOrigin, accounts:invites.map(item=>item.account),
}),{mode:0o600,flag:'wx'});
writeFileSync(join(staging,'access.txt'),invites.map(item=>
  `${item.account.name}: ${publicOrigin}/#access=${encodeURIComponent(item.code)}`).join('\n')+'\n',{mode:0o600,flag:'wx'});
renameSync(join(staging,'accounts.json'),join(directory,'accounts.json'));
renameSync(join(staging,'access.txt'),join(directory,'access.txt'));
rmdirSync(staging);
console.log(`Private Team Workspace links: ${join(directory,'access.txt')}`);
