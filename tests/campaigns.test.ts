import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createApp } from '../backend/src/app.ts';
import { openDatabase } from '../database/connection.ts';
import { seedFictionalWorkspace } from '../database/seed.ts';
import { reviewChecks } from '../shared/campaigns.ts';
import type { JourneyDraft } from '../shared/journeys.ts';

test('campaign revisions require review before export and revalidate CRM rules',async()=>{
  const db=openDatabase(':memory:');
  seedFictionalWorkspace(db);
  db.exec("UPDATE workspaces SET team_mode=1 WHERE id='fictional-demo'");
  const fixture=readFileSync(new URL('../database/migrations/008-crm-journey-builder.sql',import.meta.url),'utf8').split('\n').slice(1).join('\n');
  db.exec(fixture);
  const draft:JourneyDraft={
    id:'draft-test',provider:'mock',scenario:'fictional',objective:'retention',status:'draft',
    title:'Fixture',audienceSummary:'Fictional audience',insights:[],strategy:'Check in politely.',nextAction:'Prepare a message.',
    assumptions:[],missingInformation:[],warnings:[],humanReview:'Review the claims.',
    configuration:{scenario:'fictional',audience:{type:'customer',id:'ai-sample-new'},objective:'retention',channel:'email',duration:14,tone:'helpful',frequency:3},
    steps:[{id:'one',number:1,validation:'requires-human-review',title:'Check in',day:1,channel:'email',actionObjective:'Offer guidance',
      subject:'=1+1',message:'Hello {{first_name}}.',offeringIds:['guide'],reasoning:'A helpful reference.',followUp:'Review any replies.'}],
  };
  db.prepare("INSERT INTO ai_journey_requests(workspace_id,id,fingerprint,provider,model,started_at,status) VALUES('fictional-demo','request','test','mock','test',0,'complete')").run();
  db.prepare("INSERT INTO ai_journey_drafts(workspace_id,id,request_id,draft_json) VALUES('fictional-demo',?,'request',?)").run(draft.id,JSON.stringify(draft));
  const server=createApp(db).listen(0,'127.0.0.1');
  try{
    await once(server,'listening');
    const address=server.address();assert.ok(address&&typeof address==='object');
    const base='http://127.0.0.1:'+address.port+'/api/campaigns';
    const call=(path:string,method='GET',body?:unknown)=>fetch(base+path,{method,
      headers:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});
    const created=await call('','POST',{draftId:draft.id,name:'Fictional campaign'});
    assert.equal(created.status,201);
    const item=(await created.json()).data;
    const route='/'+item.id;
    assert.equal((await call(route+'/export','POST',{revision:1,format:'csv'})).status,409);
    assert.equal((await call(route+'/review','POST',{revision:1})).status,200);
    assert.equal((await call(route+'/approve','POST',{revision:1,checks:[],reviewer:'Tester'})).status,422);
    assert.equal((await call(route+'/approve','POST',{revision:1,checks:reviewChecks,reviewer:'Tester'})).status,200);
    const csv=await call(route+'/export','POST',{revision:1,format:'csv'});
    assert.equal(csv.status,200);
    assert.match(await csv.text(),/'=1\+1/);
    db.exec("UPDATE marketing_consents SET status='revoked' WHERE customer_id='ai-sample-new'");
    assert.equal((await call(route+'/export','POST',{revision:1,format:'csv'})).status,422);
    db.exec("UPDATE marketing_consents SET status='granted' WHERE customer_id='ai-sample-new'");
    const edited=await call(route,'PUT',{name:'Updated campaign',revision:1,steps:[{id:'one',day:2,subject:'Updated subject',message:'Updated message'}]});
    assert.equal(edited.status,200);
    assert.equal((await edited.json()).data.status,'draft');
    assert.equal((await call(route+'/export','POST',{revision:2,format:'json'})).status,409);
    assert.equal((await call(route,'PUT',{name:'Old edit',revision:1})).status,409);
    assert.equal((await call(route+'/duplicate','POST',{revision:2,name:'Independent copy'})).status,200);
    assert.equal((await call(route+'/archive','POST',{revision:2,confirm:true})).status,200);
    assert.equal((await call(route+'/delete','POST',{revision:2,confirm:true})).status,200);
    assert.equal((await call(route)).status,404);
  }finally{
    await new Promise<void>((resolve,reject)=>server.close(error=>error?reject(error):resolve()));
    db.close();
  }
});
