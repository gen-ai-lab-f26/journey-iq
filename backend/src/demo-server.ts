import { existsSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { openDatabase } from '../../database/connection.ts';
import { localHost } from '../../shared/ports.ts';
import { createDemoApp } from './demo-app.ts';
import { demoDirectory, readDemoFiles, validateDemoDatabase } from './demo-files.ts';

const envFile = process.env.JOURNEYIQ_ENV_FILE || '.env';
if (existsSync(envFile)) process.loadEnvFile(envFile);

const {config,databasePath}=readDemoFiles(demoDirectory());
const check = new DatabaseSync(databasePath,{readOnly:true});
try {validateDemoDatabase(check,config);}
finally {check.close();}
const database=openDatabase(databasePath);
const teamMode=database.prepare('SELECT team_mode FROM workspaces WHERE id=?').get('fictional-demo')?.team_mode===1;
const app=createDemoApp(database,config,'frontend/dist');
const ports=teamMode?[5180,5173]:[5180];
const servers=ports.map(po