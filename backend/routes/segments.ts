import { checkEditRevision } from '../src/edit-revision.ts';
import { randomUUID } from 'node:crypto';
import { json, Router, type Request, type Response } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { exportCsv } from '../src/customer-csv.ts';
import { atomic, getWorkspace } from '../src/customer-store.ts';
import { dateValue, invalid, object, string } from '../src/customer-validation.ts';
import { ApiError } from '../src/http.ts';
import { customMembers, customerSegmentation, listSegments, readSegmentationSettings, segmentMembers,
  segmentationSnapshot, validateDefinition, validateSegmentationSettings } from '../src/segmentation.ts';

function send(response:Response,data:unknown,status=200) { response.status(status).json({ok:true,data}); }
function referenceDate(request:Request) {
  return request.query.asOf===undefined ? undefined : dateValue(request.query.asOf);
}
function segmentBody(value:unknown) {
  const body=object(value);
  const name=string(body.name,'Segment name',100);
  if (!name) invalid('Segment name is required.');
  return {name,description:string(body.description,'Description',1000),definition:validateDefinition(body.definition)};
}

export function createSegmentsRouter(db:DatabaseSync) {
  const router=Router();
  const parse=json({limit:'32kb'});
  router.use(['/segments','/segmentation-settings'],(request,response,next)=>{
    if(request.method==='GET'||request.method==='HEAD') return next();
    if(!request.is('application/json')) return next(new ApiError(415,'JSON_REQUIRED','Use an application/json request.'));
    parse(request,response,error=>error?next(new ApiError(error.status===413?413:400,'INVALID_JSON','Invalid or oversized request body.')):next());
  });
  const snapshot=(request:Request)=>segmentationSnapshot(db,getWorkspace(db)?.id,referenceDate(request));
  const locate=(id:string,workspace:string)=>{
    if (!id.startsWith('custom-')) throw new ApiError(403,'SYSTEM_SEGMENT','Built-in segments are read only.');
    const key=id.slice(7);
    const item=db.prepare('SELECT name,description,rules_json AS rules,revision FROM segments WHERE workspace_id=? AND id=? AND deleted_at IS NULL').get(workspace,key);
    if(!item) throw new ApiError(404,'SEGMENT_NOT_FOUND','Segment was not found.');
    return {key,item};
  };
  function activeWorkspace() {
    const workspace=getWorkspace(db);
    if(!workspace) throw new ApiError(404,'SEGMENT_NOT_FOUND','Segment was not found.');
    return workspace.id;
  }
  function insert(workspace:string,name:string,description:string,rules:string) {
    const id=randomUUID();
    db.prepare('INSERT INTO segments(workspace_id,id,name,description,rules_json) VALUES (?,?,?,?,?)').run(workspace,id,name,description,rules);
    return {id:'custom-'+id};
  }
  router.get('/segmentation-settings',(_request,response)=>send(response,readSegmentationSettings(db,getWorkspace(db)?.id)));
  router.put('/segmentation-settings',(request,response)=>{
    const settings=validateSegmentationSettings(request.body);
    send(response,atomic(db,()=>{
      const workspace=getWorkspace(db,true)!.id;
      checkEditRevision(request.body,readSegmentationSettings(db,workspace).revision,Boolean(response.locals.demo));
      db.prepare(`INSERT INTO workspace_settings(workspace_id,currency) VALUES (?,?)
        ON CONFLICT(workspace_id) DO UPDATE SET currency=excluded.currency,updated_at=CURRENT_TIMESTAMP`).run(workspace,settings.currency);
      db.prepare(`INSERT INTO segmentation_settings(workspace_id,rules_json,revision) VALUES (?,?,2)
        ON CONFLICT(workspace_id) DO UPDATE SET rules_json=excluded.rules_json,revision=segmentation_settings.revision+1,updated_at=CURRENT_TIMESTAMP`).run(workspace,JSON.stringify(settings.rules));
      return readSegmentationSettings(db,workspace);
    }));
  });
  router.get('/segments',(request,response)=>{
    const data=snapshot(request);
    send(response,{asOf:data.asOf,currency:data.settings.currency,segments:listSegments(data)});
  });
  router.post('/segments/preview',(request,response)=>{
    const data=snapshot(request);
    const matches=customMembers(data,validateDefinition(object(request.body).definition));
    send(response,{asOf:data.asOf,count:matches.length,members:matches.slice(0,10)});
  });
  router.post('/segments',(request,response)=>{
    const {name,description,definition}=segmentBody(request.body);
    send(response,atomic(db,()=>insert(getWorkspace(db,true)!.id,name,description,JSON.stringify(definition))),201);
  });
  function detail(request:Request) {
    const data=snapshot(request);
    const segment=listSegments(data).find(item=>item.id===request.params.id);
    if(!segment) throw new ApiError(404,'SEGMENT_NOT_FOUND','Segment was not found.');
    return {segment,asOf:data.asOf,members:segmentMembers(data,segment)};
  }
  router.get('/segments/:id',(request,response)=>send(response,detail(request)));
  router.get('/segments/:id/export',(request,response)=>{
    const {members}=detail(request);
    const rows=members.map(member=>({reference:member.reference,name:member.name,company:member.company??'',
      type:member.type,lifecycle:member.stage,reasons:member.reasons.join(' | '),
      email:member.consent.email,sms:member.consent.sms,phone:member.consent.phone,postal:member.consent.postal}));
    response.attachment('journeyiq-segment.csv').type('text/csv').send(exportCsv(
      ['reference','name','company','type','lifecycle','reasons','email','sms','phone','postal'],rows,
    ));
  });
  router.put('/segments/:id',(request,response)=>{
    const {name,description,definition}=segmentBody(request.body);
    const workspace=activeWorkspace();
    const {key,item}=locate(request.params.id,workspace);
    checkEditRevision(request.body,Number(item.revision),Boolean(response.locals.demo));
    db.prepare(`UPDATE segments SET name=?,description=?,rules_json=?,revision=revision+1,updated_at=CURRENT_TIMESTAMP
      WHERE workspace_id=? AND id=?`).run(name,description,JSON.stringify(definition),workspace,key);
    send(response,{id:request.params.id});
  });
  router.post('/segments/:id/duplicate',(request,response)=>{
    const workspace=activeWorkspace();
    const {item}=locate(request.params.id,workspace);
    send(response,insert(workspace,String(item.name).slice(0,93)+' (copy)',String(item.description??''),String(item.rules)),201);
  });
  router.post('/segments/:id/delete',(request,response)=>{
    if(object(request.body).confirm!==true) invalid('Confirm segment deletion.');
    const workspace=activeWorkspace();
    const {key,item}=locate(request.params.id,workspace);
    checkEditRevision(request.body,Number(item.revision),Boolean(response.locals.demo));
    db.prepare('UPDATE segments SET deleted_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP,revision=revision+1 WHERE workspace_id=? AND id=?').run(workspace,key);
    send(response,{deleted:true});
  });
  router.get('/customer-segments/:id',(request,response)=>send(response,customerSegmentation(snapshot(request),request.params.id)));
  return router;
}
