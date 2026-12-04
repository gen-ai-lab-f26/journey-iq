import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { createApp } from '../backend/src/app.ts';
import { prepareCrmContext } from '../backend/src/ai/crm-context.ts';
import { openDatabase } from '../database/connection.ts';
import { seedFictionalWorkspace } from '../database/seed.ts';

test('analytics filter dates and separate currencies while workspace preferences persist',async()=>{
  const db=openDatabase(':memory:');
  seedFictionalWorkspace(db);
  db.exec(`INSERT INTO customer_transactions(workspace_id,id,customer_id,date,description,quantity,amount_minor,currency)
    VALUES ('fictional-demo','cad-fixture','c1','2026-10-15','Synthetic sale',1,900,'CAD')`);
  const server=createApp(db).listen(0,'127.0.0.1');
  try{
    await once(server,'listening');
    const address=server.address();assert.ok(address&&typeof address==='object');
    const base='http://127.0.0.1:'+address.port+'/api';
    const analytics=await fetch(base+'/analytics?from=2026-10-01&to=2026-10-31');
    assert.equal(analytics.status,200);
    assert.deepEqual((await analytics.json()).data.averages,[
      {currency:'CAD',minor:900,transactions:1},{currency:'USD',minor:4000,transactions:1},
    ]);
    assert.equal((await fetch(base+'/analytics?from=2026-12-02&to=2026-01-01')).status,400);
    const settings=await(await fetch(base+'/workspace-preferences')).json();
    const input={...settings.data,name:'Fictional office',currency:'CAD',timezone:'America/Toronto',tone:'professional',
      channels:['sms'],minimumGap:5,defaultDuration:12,exportFormat:'json'};
    const updated=await fetch(base+'/workspace-preferences',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(input)});
    assert.equal(updated.status,200);
    const view=(await(await fetch(base+'/workspace-preferences')).json()).data;
    assert.deepEqual({...view,revision:input.revision},input);
    assert.throws(()=>prepareCrmContext(db,'fictional-demo',{scenario:'fictional',audience:{type:'customer',id:'c1'},
      objective:'retention',channel:'email',duration:14,tone:'helpful'}),/not approved/);
    assert.equal((await fetch(base+'/workspace-preferences',{method:'PUT',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({...input,timezone:'Invalid/Timezone'})})).status,400);
  }finally{
    await new Promise<void>((resolve,reject)=>server.close(error=>error?reject(error):resolve()));
    db.close();
  }
});
