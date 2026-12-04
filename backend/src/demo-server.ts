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
const servers=ports.map(port=>{
  const server=app.listen(port,localHost,()=>console.log(`Protected JourneyIQ workspace listening at http://${localHost}:${port}`));
  server.requestTimeout=20000;
  server.headersTimeout=12000;
  return server;
});
let stopping=false;
function stop() {
  if(stopping) return;
  stopping=true;
  let remaining=servers.length;
  for(const server of servers) server.close(()=>{
    if(--remaining===0) database.close();
  });
}
for(const signal of ['SIGINT','SIGTERM'] as const) process.once(signal,stop);
for(const server of servers) server.on('error',error=>{
  console.error(error.message);
  process.exitCode=1;
  stop();
});
