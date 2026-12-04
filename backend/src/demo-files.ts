import { randomBytes, scryptSync } from 'node:crypto';
import { existsSync, lstatSync, readFileSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';

export type DemoAccount = { name: string; salt: string; hash: string };
export type DemoConfig = { marker: string; accounts: DemoAccount[]; publicOrigin?: string; ngrokOrigin?: string; edgeOriginHost?: string; publicEditing?: boolean; aiUnlockEnabled?: boolean };
export const demoPublicOrigin = /^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/;
export const localhostRunOrigin = /^https:\/\/[a-z0-9-]+\.app\.lhr\.life$/;
export const ngrokFreeOrigin = /^https:\/\/[a-z0-9-]+\.ngrok-free\.(?:app|dev)$/;

export const demoDirectory = () => resolve(process.env.JOURNEYIQ_DEMO_DIR || join(
  homedir(), process.platform === 'darwin' ? 'Library/Application Support' : '.local/share', 'JourneyIQ Shared Demo',
));
const hex = (size: number) => randomBytes(size).toString('hex');

export function newDemoInvite(name: string) {
  const token = randomBytes(32).toString('base64url');
  const salt = hex(16);
  return { code: `${name}.${token}`, account:{ name,salt,hash:scryptSync(token,salt,64).toString('hex') } };
}

export function readDemoFiles(directory: string) {
  const root=realpathSync(directory);
  const file=(name:string)=>{
    const path=join(root,name);
    const stat=lstatSync(path);
    if (!stat.isFile() || stat.isSymbolicLink() || (stat.mode&0o077)!==0) {
      throw new Error('Demo files must be regular files with owner-only permissions.');
    }
    return path;
  };
  const config=JSON.parse(readFileSync(file('accounts.json'),'utf8')) as DemoConfig;
  if ((config.publicOrigin !== undefined && !demoPublicOrigin.test(config.publicOrigin) &&
      !(config.publicEditing && localhostRunOrigin.test(config.publicOrigin))) ||
      (config.edgeOriginHost !== undefined && (!config.publicOrigin || !/^[a-f\d]{48}\.invalid$/.test(config.edgeOriginHost))) ||
      (config.publicEditing !== undefined && typeof config.publicEditing !== 'boolean') ||
      (config.publicEditing && !config.edgeOriginHost) ||
      (config.ngrokOrigin !== undefined && (!config.publicEditing || !config.publicOrigin || !ngrokFreeOrigin.test(config.ngrokOrigin))) ||
      (config.aiUnlockEnabled !== undefined && typeof config.aiUnlockEnabled !== 'boolean') ||
      (config.aiUnlockEnabled && !config.publicEditing) ||
      !/^[a-f\d]{48}$/.test(config.marker) || !Array.isArray(config.accounts) ||
      config.accounts.length!==2 || new Set(config.accounts.map(account=>account.name)).size!==2 ||
      config.accounts.some(account=>!/^[a-z][a-z\d-]{2,31}$/.test(account.name) ||
        !/^[a-f\d]{32}$/.test(account.salt) || !/^[a-f\d]{128}$/.test(account.hash))) {
    throw new Error('Invalid demo account configuration.');
  }
  return {config,databasePath:file('shared-demo.sqlite')};
}

export function validateDemoDatabase(db:DatabaseSync, config:DemoConfig) {
  const marker=db.prepare('SELECT marker FROM demo_database_guard LIMIT 1').get()?.marker;
  const workspaces=db.prepare('SELECT id,is_fictional FROM workspaces').all();
  if (marker!==config.marker || workspaces.length!==1 || workspaces[0].id!=='fictional-demo' || workspaces[0].is_fictional!==1) {
    throw new Error('Refusing to serve a database without the matching fictional demo workspace.');
  }
}

export function ensureDemoDoesNotExist(directory:string) {
  if(existsSync(directory)) throw new Error('Demo directory already exists. Existing credentials and data were preserved.');
}
