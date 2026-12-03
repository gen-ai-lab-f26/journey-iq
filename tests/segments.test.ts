import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import type { DatabaseSync } from 'node:sqlite';
import { createApp } from '../backend/src/app.ts';
import { journeyContext } from '../backend/src/journey-context.ts';
import { customerSegmentation, listSegments, segmentationSnapshot, validateDefinition, validateSegmentationSettings } from '../backend/src/segmentation.ts';
import { openDatabase } from '../database/connection.ts';
import { defaultRules } from '../shared/segments.ts';

const asOf='2026-12-03';
const date=(days:number)=>new Date(Date.parse(asOf)-days*86400000).toISOString().slice(0,10);
const workspace='fictional-segments';
function fixtures(db:DatabaseSync) {
  db.prepare('INSERT INTO workspaces(id,name,is_fictional) VALUES (?,?,1)').run(workspace,'Fictional segmentation test');
  db.prepare('INSERT INTO workspace_settings(workspace_id,currency,timezone) VALUES (?,?,?)').run(workspace,'USD','UTC');
  const customer=db.prepare(`INSERT INTO customers(workspace_id,id,external_ref,display_name,customer_type,lead_status,lifecycle,tags_json,created_at)
    VALUES (?,?,?,?,?,?,'active',?,?)`);
  for (const [id,type,lead,tags] of [
    ['new','individual',null,'[]'],['active','individual',null,'[]'],['loyal','business',null,'["priority"]'],
    ['risk','individual',null,'[]'],['inactive','individual',null,'[]'],['prospect','individual','prospect','[]'],
    ['missing','individual',null,'[]'],['foreign','individual',null,'[]'],
  ] as const) customer.run(workspace,id,'F-'+id,'Fictional '+id,type,lead,tags,date(300));
  db.prepare(`INSERT INTO offerings(workspace_id,id,code,name,kind,repeat_eligible) VALUES
    (?,'subscription','SUB','Fictional plan','subscription',0),(?,'eligible','ITEM','Eligible item','digital',1)`).run(workspace,workspace);
  const add=db.prepare(`INSERT INTO customer_transactions(workspace_id,id,customer_id,date,description,offering_id,quantity,amount_minor,currency)
    VALUES (?,?,?,?,'Fictional purchase',?,1,?,?)`);
  const purchase=(id:string,customer:string,days:number,minor=100,offering:string|null=null,currency='USD')=>
    add.run(workspace,id,customer,date(days),offering,minor,currency);
  purchase('n','new',30);
  purchase('a','active',59);
  purchase('l1','loyal',89,50000,'subscription');
  purchase('l2','loyal',45);
  purchase('l3','loyal',1);
  purchase('r','risk',60);
  purchase('i','inactive',120);
  purchase('f','foreign',5,900000,null,'EUR');
  db.prepare(`INSERT INTO marketing_consents(workspace_id,customer_id,channel,status,effective_at)
    VALUES (?,'loyal','email','granted',?)`).run(workspace,date(2));
}

test('fixed-date lifecycle priorities, exact boundaries, and independent behavior rules',()=>{
  const db=openDatabase(':memory:');
  try {
    fixtures(db);
    const snapshot=segmentationSnapshot(db,workspace,asOf);
    const stage = (id:string)=>customerSegmentation(snapshot,id).stage;
    assert.deepEqual(['new','active','loyal','risk','inactive','prospect','missing','foreign'].map(stage),
      ['new','active','loyal','at-risk','inactive','prospect','unclassified','new']);
    const behavior=customerSegmentation(snapshot,'loyal').behaviors.map(item=>item.key);
    assert.deepEqual(behavior,['high-value','frequent','subscription','consented','b2b']);
    assert.ok(!customerSegmentation(snapshot,'foreign').behaviors.some(item=>item.key==='high-value'));
    assert.equal(snapshot.customers.find(item=>item.facts.customer.id==='missing')?.facts.consent.email,'unknown');
    assert.equal(snapshot.customers.find(item=>item.facts.customer.id==='inactive')?.facts.customer.manual,'active');
    assert.equal(listSegments(snapshot).filter(segment=>segment.kind==='lifecycle').reduce((sum,segment)=>sum+segment.count,0),8);
    assert.throws(()=>validateSegmentationSettings({currency:'USD',rules:{...defaultRules,activeDays:120}}),/new days/);
    assert.throws(()=>validateDefinition({mode:'and',conditions:[{field:'spending',operator:'between',value:20,end:10}]}),/Upper bound/);
    const context=journeyContext(db,workspace,{customerId:'loyal'},asOf);
    assert.ok(context.eligibleOfferings.some(item=>item.id==='eligible'));
    assert.ok(!context.eligibleOfferings.some(item=>item.id==='subscription'));
    assert.equal(context.consent?.sms,'unknown');
    const segment=journeyContext(db,workspace,{segmentId:'behavior-high-value'},asOf);
    assert.equal(segment.count,1);
    assert.equal(segment.lifecycle?.loyal,1);
    assert.ok(!JSON.stringify(context).includes('Fictional loyal'));
  } finally {db.close();}
});

test('segments preview AND/OR, update on transactions and rules, and persist after restart',async()=>{
  const temp=await mkdtemp(join(tmpdir(),'journeyiq-segments-'));
  const path=join(temp,'fixture.sqlite');
  let db=openDatabase(path);
  fixtures(db);
  let server=createApp(db).listen(0,'127.0.0.1');
  await once(server,'listening');
  async function call(route:string,method='GET',body?:unknown) {
    const address=server.address();
    assert.ok(address&&typeof address==='object');
    const response=await fetch(`http://127.0.0.1:${address.port}/api/${route}`,{method,
      ...(body===undefined?{}:{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}),
    });
    return {status:response.status,body:response.headers.get('Content-Type')?.includes('json')?await response.json():await response.text()};
  }
  const close=async()=>{
    try {await new Promise<void>((resolve,reject)=>server.close(error=>error?reject(error):resolve()));}
    finally {db.close();}
  };
  const condition=[{field:'type',operator:'eq',value:'business'},{field:'purchases',operator:'gt',value:0}];
  try {
    const and={mode:'and',conditions:condition};
    const or={mode:'or',conditions:condition};
    assert.equal((await call('segments/preview?asOf='+asOf,'POST',{definition:and})).body.data.count,1);
    assert.equal((await call('segments/preview?asOf='+asOf,'POST',{definition:or})).body.data.count,6);
    assert.equal((await call('segments/preview?asOf='+asOf,'POST',{definition:{mode:'and',conditions:[{field:'email',operator:'unknown'}]}})).body.data.count,7);
    const added=await call('segments','POST',{name:'=Fictional business buyers',description:'Fictional test',definition:and});
    assert.equal(added.status,201);
    const id=added.body.data.id;
    assert.equal((await call('segments/'+id+'?asOf='+asOf)).body.data.members[0].id,'loyal');
    const duplicate=await call('segments/'+id+'/duplicate','POST',{});
    assert.equal(duplicate.status,201);
    const copy=duplicate.body.data.id;
    assert.equal((await call('segments/'+copy,'PUT',{name:'Any purchasing customer',definition:or})).status,200);
    assert.equal((await call('segments/'+copy+'?asOf='+asOf)).body.data.members.length,6);
    assert.equal((await call('segments/'+copy+'/delete','POST',{})).status,400);
    assert.equal((await call('segments/'+copy+'/delete','POST',{confirm:true})).status,200);
    assert.equal((await call('segments/'+copy)).status,404);
    const checkout=await call('customers/missing/transactions','POST',{date:asOf,description:'Fictional purchase',quantity:1,amount:100,currency:'USD'});
    assert.equal(checkout.status,201);
    assert.equal((await call('customer-segments/missing?asOf='+asOf)).body.data.stage,'new');
    const rules={...defaultRules,riskDays:70,inactiveDays:125,activeDays:69,highValueMinor:90000};
    assert.equal((await call('segmentation-settings','PUT',{currency:'USD',rules:{...rules,inactiveDays:50}})).status,400);
    assert.equal((await call('segmentation-settings','PUT',{currency:'USD',rules})).status,200);
    assert.equal((await call('customer-segments/risk?asOf='+asOf)).body.data.stage,'active');
    assert.equal((await call('segments/behavior-high-value?asOf='+asOf)).body.data.segment.count,0);
    assert.equal((await call('segments/'+id+'/export?asOf='+asOf)).status,200);
    await close();
    db=openDatabase(path);
    server=createApp(db).listen(0,'127.0.0.1');
    await once(server,'listening');
    assert.equal((await call('segments/'+id+'?asOf='+asOf)).body.data.segment.count,1);
    assert.equal((await call('segmentation-settings')).body.data.rules.riskDays,70);
    assert.equal((await call('customers/loyal')).body.data.customer.lifecycle,'active');
  }finally{await close();await rm(temp,{recursive:true,force:true});}
});
