import { mkdtempSync, renameSync, rmdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { demoDirectory, newDemoInvite, readDemoFiles } from '../backend/src/demo-files.ts';

const root = demoDirectory();
const { config } = readDemoFiles(root);
if (!config.publicEditing) throw new Error('The team workspace must use public-editing mode.');
const codes = config.accounts.map(account => newDemoInvite(account.name));
const stage = mkdtempSync(join(root,'.ai-codes-'));
const access = join(root,'gemini-access.txt');
writeFileSync(join(stage,'gemini-access.txt'),codes.map(item=>item.code).join('\n')+'\n',{mode:0o600});
writeFileSync(join(stage,'accounts.json'),JSON.stringify({...config,aiUnlockEnabled:true,accounts:codes.map(item=>item.account)}),{mode:0o600});
renameSync(join(stage,'gemini-access.txt'),access);
renameSync(join(stage,'accounts.json'),join(root,'accounts.json'));
rmdirSync(stage);
console.log('Reusable codes written to the owner-only file:',access);
