import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { createApp } from '../backend/src/app.ts';
import { openDatabase } from '../database/connection.ts';

async function start(path: string) {
  const database = openDatabase(path);
  const server = createApp(database).listen(0,'127.0.0.1');
  try { await once(server,'listening'); } catch (failure) { database.close(); throw failure; }
  const address=server.address();
  assert.ok(address && typeof address==='object');
  return {
    async call(endpoint:string, method='GET', body?:unknown) {
      const response=await fetch(`http://127.0.0.1:${address.port}/api${endpoint}`,{
        method,...(body===undefined?{}:{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}),
      });
      return {status:response.status,data:response.headers.get('Content-Type')?.includes('json') ? await response.json() : await response.text()};
    },
    async close() {
      try {await new Promise<void>((resolve,reject)=>server.close(error=>error?reject(error):resolve()));}
      finally {database.close();}
    },
  };
}

test('catalog CRUD, historical transactions, eligibility, and restart persistence',async()=>{
  const temp=await mkdtemp(join(tmpdir(),'journeyiq-catalog-'));
  const path=join(temp,'catalog.sqlite');
  let api=await start(path);
  try {
    const physical={code:'F-STOCK',name:'Fictional stock kit',kind:'physical',category:'Kits',price:'29.50',currency:'USD',inventory:'5'};
    const created=await api.call('/offerings','POST',physical);
    assert.equal(created.status,201);
    const kit=created.data.data.id;
    const service=(await api.call('/offerings','POST',{code:'F-SERVICE',name:'Fictional service',kind:'service',price:'12'})).data.data;
    assert.equal(service.inventory,'');
    const subscription=(await api.call('/offerings','POST',{code:'F-SUB',name:'Fictional subscription',kind:'subscription',billing:'monthly',repeat:'yes',interval:'30',complementary:'F-SERVICE',upgrades:'F-SERVICE'})).data.data;
    assert.equal(subscription.billing,'monthly');
    assert.equal((await api.call('/offerings/'+service.id,'PUT',{...service,upgrades:'F-SUB'})).status,400);
    assert.equal((await api.call('/offerings/'+service.id,'PUT',{...service,complementary:'F-SERVICE'})).status,400);
    assert.equal((await api.call('/offerings','POST',{...physical,code:'f-stock'})).status,409);
    assert.equal((await api.call('/offerings','POST',{...physical,code:'bad-price',price:'-1'})).status,400);
    assert.equal((await api.call('/offerings','POST',{...physical,code:'bad-stock',inventory:'-1'})).status,400);
    assert.equal((await api.call('/offerings','POST',{...physical,code:'bad-currency',currency:'ZZZ'})).status,400);
    const unavailable=(await api.call('/offerings','POST',{name:'Unavailable',kind:'digital',status:'unavailable'})).data.data;
    const empty=(await api.call('/offerings','POST',{name:'Out of stock',kind:'physical',inventory:'0'})).data.data;
    const disabled=(await api.call('/offerings','POST',{name:'Disabled',kind:'service',ai:'no'})).data.data;
    const discontinued=(await api.call('/offerings','POST',{name:'Discontinued',kind:'service',status:'discontinued'})).data.data;
    const matching=await api.call('/offerings?search=stock&kind=physical&category=Kits&status=available&sort=price');
    assert.equal(matching.data.data.matched,1);
    const customer=(await api.call('/customers','POST',{reference:'fictional',firstName:'Sample'})).data.data;
    const transaction=async (offering:string,amount:number) => api.call('/customers/'+customer.id+'/transactions','POST',{
      date:'2026-11-02',description:'Recorded purchase',quantity:1,amount,currency:'USD',offering,
    });
    assert.equal((await transaction(kit,2950)).status,201);
    assert.equal((await transaction(subscription.id,1000)).status,201);
    assert.equal((await api.call('/offerings/'+kit,'PUT',{...physical,price:'40.00',complementary:'F-SERVICE',upgrades:'F-SUB'})).status,200);
    const before=(await api.call('/offerings/eligible/'+customer.id+'?asOf=2026-12-01')).data.data;
    const why=(id:string)=>before.excluded.find((item:{id:string})=>item.id===id).reasons.join(' ');
    assert.match(why(kit),/repeat purchases are disabled/);
    assert.match(why(subscription.id),/30 days/);
    assert.match(why(unavailable.id),/unavailable/);
    assert.match(why(empty.id),/out of stock/);
    assert.match(why(disabled.id),/disabled/);
    assert.match(why(discontinued.id),/discontinued/);
    const after=(await api.call('/offerings/eligible/'+customer.id+'?asOf=2026-12-02')).data.data;
    assert.deepEqual(after.eligible.find((item:{id:string})=>item.id===subscription.id).complementary,[service.id]);
    assert.deepEqual(after.eligible.find((item:{id:string})=>item.id===subscription.id).upgrades,[service.id]);
    assert.deepEqual(after.purchaseRecommendations.find((item:{purchasedOfferingId:string})=>item.purchasedOfferingId===kit),
      {purchasedOfferingId:kit,complementary:[service.id],upgrades:[subscription.id]});
    assert.equal((await api.call('/offerings/'+kit+'/archive','POST',{})).status,400);
    assert.equal((await api.call('/offerings/'+kit+'/archive','POST',{confirm:true})).status,200);
    assert.equal((await transaction(kit,3500)).status,201);
    await api.close();
    api=await start(path);
    const detail=(await api.call('/offerings/'+kit)).data.data;
    assert.equal(detail.offering.status,'archived');
    assert.equal(detail.offering.priceMinor,4000);
    assert.deepEqual(detail.transactions.map((entry:{amount:number})=>entry.amount).sort(),[2950,3500]);
    assert.equal((await api.call('/customers/'+customer.id)).data.data.transactions.length,3);
    assert.deepEqual((await api.call('/workspace/overview')).data.data.revenue,[{currency:'USD',minor:7450}]);
    assert.match((await api.call('/offerings/export?search=F-STOCK')).data,/F-STOCK/);
  } finally {await api.close();await rm(temp,{recursive:true,force:true});}
});

test('catalog CSV maps nonstandard headers and safely imports selected records',async()=>{
  const api=await start(':memory:');
  try {
    const csv='\uFEFF ITEM NAME ,Offering Type,SKU,Unit Price,Item Description,Owner\r\n'
      + 'Fictional plan,Subscription,,20.00,"Includes service, training",Ignored\r\n'
      + '=Spreadsheet,Digital Product,DUP,10.50,,Ignored\r\n'
      + 'Repeat,digital,dup,12,,Ignored\r\n'
      + 'Bad price,Physical Product,BAD,-10,,Ignored\r\n';
    const info=await api.call('/offerings/import/columns','POST',{csv});
    const mapping=info.data.data.suggested;
    assert.deepEqual(mapping,['name','kind','code','price','description',null]);
    assert.equal((await api.call('/offerings/import/preview','POST',{csv,mapping:['name','kind','name','price','description',null]})).status,400);
    const preview=(await api.call('/offerings/import/preview','POST',{csv,mapping})).data.data;
    assert.deepEqual([preview.valid,preview.duplicates,preview.invalid,preview.unmapped],[2,1,1,1]);
    assert.equal((await api.call('/offerings/import','POST',{csv,mapping,confirm:true,skipInvalid:true,skipDuplicates:false})).status,409);
    const result=await api.call('/offerings/import','POST',{csv,mapping,confirm:true,skipInvalid:true,skipDuplicates:true});
    assert.deepEqual(result.data.data,{imported:2,skipped:2,invalid:1,duplicates:1,failed:0});
    const detail=(await api.call('/offerings?search=Fictional+plan')).data.data.records[0];
    assert.match(detail.code,/^[0-9a-f-]{36}$/);
    assert.equal(detail.description,'Includes service, training');
    const semicolon=await api.call('/offerings/import/columns','POST',{csv:'Product Name;Type;Description\nTest;Service;"Contains, commas"'});
    assert.deepEqual(semicolon.data.data.suggested,['name','kind','description']);
    const exported=await api.call('/offerings/export');
    assert.match(exported.data,/"'=Spreadsheet"/);
  } finally {await api.close();}
});
