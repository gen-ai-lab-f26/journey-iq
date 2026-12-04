import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, writeFile, mkdir, rm } from 'node:fs/promises';
import { createServer, request, type IncomingHttpHeaders } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { createDemoApp } from '../backend/src/demo-app.ts';
import { newDemoInvite } from '../backend/src/demo-files.ts';
import { openDatabase } from '../database/connection.ts';
import { seedFictionalWorkspace } from '../database/seed.ts';

test('team workspace opens directly on loopback and gates remote access with private links', async () => {
  const directory=await mkdtemp(join(tmpdir(),'journeyiq-team-test-'));
  const path=join(directory,'fictional.sqlite');
  const db=openDatabase(path);
  const a=newDemoInvite('tester-one');
  const b=newDemoInvite('tester-two');
  const publicOrigin='https://test.trycloudflare.com';
  const config={marker:'fictional-test-marker',publicOrigin,accounts:[a.account,b.account]};
  let app:ReturnType<typeof createDemoApp>;
  const local=createServer((req,res)=>app(req,res));
  const tunnel=createServer((req,res)=>app(req,res));
  try {
    await mkdir(join(directory,'assets'));
    await writeFile(join(directory,'index.html'),'<html lang="en"><script src="/assets/test.js"></script></html>');
    await writeFile(join(directory,'assets/test.js'),'console.log("fixture")');
    await writeFile(join(directory,'assets/index-abcdefgh.js'),'console.log("cache fixture");\n'.repeat(500));
    await writeFile(join(directory,'assets/test.js.map'),'{}');
    seedFictionalWorkspace(db);
    assert.throws(()=>createDemoApp(db,config,directory));
    db.exec('CREATE TABLE demo_database_guard(marker TEXT PRIMARY KEY) STRICT');
    db.prepare('INSERT INTO demo_database_guard(marker) VALUES (?)').run(config.marker);
    local.listen(0,'127.0.0.1');
    tunnel.listen(0,'127.0.0.1');
    await Promise.all([once(local,'listening'),once(tunnel,'listening')]);
    const localAddress=local.address(), tunnelAddress=tunnel.address();
    assert.ok(localAddress&&typeof localAddress==='object'&&tunnelAddress&&typeof tunnelAddress==='object');
    app=createDemoApp(db,config,directory,localAddress.port);
    const localOrigin=`http://127.0.0.1:${localAddress.port}`;
    const call=(side:'local'|'tunnel',route:string,method='GET',body?:unknown,cookie?:string,overrides:Record<string,string>={})=>{
      const payload=body===undefined?undefined:JSON.stringify(body);
      const remote=side==='tunnel';
      return new Promise<{status:number;headers:IncomingHttpHeaders;text:string}>((resolve,reject)=>{
        const req=request({host:'127.0.0.1',port:remote?tunnelAddress.port:localAddress.port,path:route,method,headers:{
          ...(remote?{Host:new URL(publicOrigin).host,'X-Forwarded-Proto':'https','Cf-Connecting-Ip':'203.0.113.1'}:{}),
          ...(!['GET','HEAD'].includes(method)?{Origin:remote?publicOrigin:localOrigin}:{}),
          ...(payload?{'Content-Type':'application/json','Content-Length':Buffer.byteLength(payload)}:{}),
          ...(cookie?{Cookie:cookie}:{}),...overrides,
        }},response=>{
          let text='';
          response.setEncoding('utf8');
          response.on('data',chunk=>{text+=chunk;});
          response.on('end',()=>resolve({status:response.statusCode??0,headers:response.headers,text}));
          response.on('error',reject);
        });
        req.on('error',reject);req.end(payload);
      });
    };
    assert.match((await call('local','/')).text,/data-shared-demo="true"/);
    assert.equal((await call('local','/api/health')).status,200);
    assert.equal((await call('local','/api/health')).headers['cache-control'],'no-store');
    const asset=await call('local','/assets/index-abcdefgh.js','GET',undefined,undefined,{'Accept-Encoding':'br'});
    assert.equal(asset.headers['content-encoding'],'br');
    assert.equal(asset.headers['cache-control'],'public, max-age=31536000, immutable');
    assert.match((await call('tunnel','/')).text,/Use your private team access link/);
    assert.equal((await call('tunnel','/login')).status,404);
    for(const endpoint of ['/api/health','/api/customers','/api/workspace/overview','/api/segments','/api/offerings','/API/health']) {
      assert.equal((await call('tunnel',endpoint)).status,401);
    }
    assert.equal((await call('tunnel','/assets/test.js')).status,404);
    assert.equal((await call('tunnel','/api/health','GET',undefined,undefined,{Host:`127.0.0.1:${tunnelAddress.port}`,'X-Forwarded-Proto':'http'})).status,400);
    assert.equal((await call('tunnel','/','GET',undefined,undefined,{Host:'other.trycloudflare.com'})).status,400);
    assert.equal((await call('tunnel','/team-access','POST',{code:a.code},undefined,{Origin:'https://other.example'})).status,403);
    assert.equal((await call('tunnel','/team-access','POST',{code:a.account.name+'.'+'0'.repeat(43)})).status,401);
    async function redeem(code:string) {
      const response=await call('tunnel','/team-access','POST',{code});
      assert.equal(response.status,204);
      const cookie=response.headers['set-cookie']![0];
      assert.match(cookie,/^__Host-journeyiq_team=/);
      assert.match(cookie,/Secure/);
      assert.match(cookie,/HttpOnly/);
      assert.match(cookie,/SameSite=Strict/);
      return cookie.split(';',1)[0];
    }
    const first=await redeem(a.code), second=await redeem(b.code);
    assert.notEqual(first,second);
    assert.match((await call('tunnel','/customers','GET',undefined,first)).text,/data-shared-demo="true"/);
    assert.equal((await call('tunnel','/assets/test.js','GET',undefined,first)).status,200);
    for(const endpoint of ['/.env','/private-data/shared-demo.sqlite','/src/main.tsx','/@vite/client','/assets/test.js.map','/assets/.git']) {
      assert.equal((await call('tunnel',endpoint,'GET',undefined,first)).status,404);
    }
    const payload={reference:'DEMO-TEAM-TEST',firstName:'Fictional create'};
    assert.equal((await call('local','/api/customers','POST',payload,undefined,{Origin:'https://other.example'})).status,403);
    const added=await call('local','/api/customers','POST',payload);
    assert.equal(added.status,201);
    const id=JSON.parse(added.text).data.id;
    const profile=await call('tunnel','/api/customers/'+id,'GET',undefined,second);
    const version=JSON.parse(profile.text).data.customer.revision;
    assert.equal((await call('tunnel','/api/customers/'+id,'PUT',payload,second)).status,428);
    assert.equal((await call('tunnel','/api/customers/'+id,'PUT',{...payload,revision:version,firstName:'Fictional edited'},second)).status,200);
    assert.equal((await call('local','/api/customers/'+id,'PUT',{...payload,revision:version})).status,409);
    const reopened=openDatabase(path);
    try {assert.equal(reopened.prepare('SELECT first_name FROM customers WHERE id=?').get(id)?.first_name,'Fictional edited');}
    finally {reopened.close();}
    const catalog=await call('tunnel','/api/offerings','POST',{name:'Fictional revision test',kind:'service'},first);
    assert.equal(catalog.status,201);
    const offering=JSON.parse(catalog.text).data;
    assert.equal((await call('local','/api/offerings/'+offering.id,'PUT',{...offering,price:'20'})).status,200);
    assert.equal((await call('tunnel','/api/offerings/'+offering.id,'PUT',{...offering,price:'30'},second)).status,409);
    for(let i=0;i<6;i++) assert.equal((await call('tunnel','/api/ai/generate','POST',{},first)).status,404);
    assert.equal((await call('tunnel','/api/ai/generate','POST',{},first)).status,429);
    assert.equal((await call('tunnel','/team-access/end','POST',undefined,first)).status,303);
    assert.equal((await call('tunnel','/api/health','GET',undefined,first)).status,401);
    assert.equal((await call('tunnel','/api/health','GET',undefined,second)).status,200);
    for(let i=0;i<6;i++) {
      const invalid=await call('tunnel','/team-access','POST',{code:'bad'});
      if(i===5) assert.equal(invalid.status,429);
    }
    const edgeOriginHost='a'.repeat(48)+'.invalid';
    app=createDemoApp(db,{...config,edgeOriginHost},directory,localAddress.port);
    const edgeHeaders={Host:edgeOriginHost};
    assert.equal((await call('tunnel','/api/health')).status,400);
    assert.equal((await call('tunnel','/api/health','GET',undefined,undefined,{...edgeHeaders,'X-Forwarded-Proto':'http'})).status,400);
    const edgePage=await call('tunnel','/','GET',undefined,undefined,edgeHeaders);
    assert.equal(edgePage.status,200);
    assert.doesNotMatch(edgePage.text,/data-shared-demo|private team access link/);
    assert.equal((await call('tunnel','/team-access','POST',{code:a.code},undefined,edgeHeaders)).status,404);
    const route='/api/customers/'+id;
    const readEdge=await call('tunnel',route,'GET',undefined,undefined,edgeHeaders);
    assert.equal(readEdge.status,200);
    const edgeRevision=JSON.parse(readEdge.text).data.customer.revision;
    assert.equal((await call('tunnel',route,'PUT',{...payload,revision:edgeRevision},undefined,{...edgeHeaders,Origin:'https://other.example'})).status,403);
    assert.equal((await call('tunnel',route,'PUT',{...payload,revision:edgeRevision,firstName:'Fictional edge edit'},undefined,edgeHeaders)).status,200);
    assert.equal(JSON.parse((await call('local',route)).text).data.customer.firstName,'Fictional edge edit');
    app=createDemoApp(db,{...config,edgeOriginHost,publicEditing:true},directory,localAddress.port);
    assert.match((await call('tunnel','/','GET',undefined,undefined,edgeHeaders)).text,/data-public-workspace="true"/);
    assert.equal((await call('tunnel','/api/ai/journeys/generate','POST',{},undefined,edgeHeaders)).status,403);
    assert.equal((await call('tunnel','/api/customers','POST',{reference:'PUBLIC-FIXTURE',firstName:'Public fixture'},undefined,edgeHeaders)).status,201);
    app=createDemoApp(db,{...config,edgeOriginHost,publicEditing:true,aiUnlockEnabled:true},directory,localAddress.port);
    assert.equal((await call('tunnel','/api/ai/journeys/generate','POST',{},undefined,edgeHeaders)).status,403);
    for(const account of [a,b]) {
      const unlocked=await call('tunnel','/api/ai/access','POST',{code:account.code},undefined,edgeHeaders);
      assert.equal(unlocked.status,204);
      const cookie=unlocked.headers['set-cookie']![0].split(';',1)[0];
      assert.match(cookie,/^__Host-journeyiq_ai=/);
      const access=await call('tunnel','/api/ai/access','GET',undefined,cookie,edgeHeaders);
      assert.equal(JSON.parse(access.text).data.unlocked,true);
      assert.equal((await call('tunnel','/api/ai/journeys/generate','POST',{},cookie,edgeHeaders)).status,400);
    }
  } finally {
    await Promise.all([local,tunnel].filter(server=>server.listening).map(server=>new Promise<void>((resolve,reject)=>server.close(error=>error?reject(error):resolve()))));
    db.close();
    await rm(directory,{recursive:true,force:true});
  }
});
