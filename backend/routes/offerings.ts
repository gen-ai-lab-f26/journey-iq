import { checkEditRevision } from '../src/edit-revision.ts';
import { json, Router, type Request, type Response } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { catalogFields, offeringKinds, offeringStatuses, type CatalogField } from '../../shared/offerings.ts';
import type { ImportInspection, ImportPreview, ImportRow, ImportSummary } from '../../shared/customers.ts';
import { exportCsv, readCustomerCsv } from '../src/customer-csv.ts';
import { choice, dateValue, integer, invalid, object, string } from '../src/customer-validation.ts';
import { atomic, getWorkspace } from '../src/customer-store.ts';
import { catalogDetail, catalogInput, catalogRecords, duplicateOffering, findOffering, relationshipTargets, saveOffering } from '../src/catalog-store.ts';
import { ApiError } from '../src/http.ts';
import { offeringEligibility } from '../src/offering-eligibility.ts';

const aliases: Partial<Record<CatalogField, string[]>> = {
  code: ['sku','reference','product code','product id','item code','external id'], name: ['product name','offering name','item name','title','service name'],
  kind: ['type','offering type','product type','item type'], category: ['product category','category name'], description: ['item description','product description'],
  price: ['unit price','list price','sale price'], currency: ['currency code'], billing: ['billing frequency','billing interval'],
  status: ['availability','availability status'], inventory: ['inventory quantity','quantity in stock','stock'],
  audience: ['target audience'], targetType: ['customer type'], repeat: ['repeat purchase','repeat purchase eligibility'],
  interval: ['interval days','renewal interval','repurchase interval'], complementary: ['related offerings','related skus'],
  upgrades: ['upgrade options','upsell options'], ai: ['AI eligible','AI recommendation eligibility'],
};
const token = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, '');
function suggest(headers: string[]) {
  const mapping: (CatalogField | null)[] = headers.map(() => null);
  for (const key of catalogFields) {
    const find = (options: string[]) => headers.findIndex((header,index) => !mapping[index] && options.some(option => token(option) === token(header)));
    const exact = find([key]);
    const index = exact >= 0 ? exact : find(aliases[key] ?? []);
    if (index >= 0) mapping[index] = key;
  }
  return mapping;
}
function uploaded(body: Record<string, unknown>) {
  if (typeof body.csv !== 'string' || !body.csv.trim() || Buffer.byteLength(body.csv)>500000) invalid('Select a CSV up to 500 KB.');
  return readCustomerCsv(body.csv);
}
function mapped(value: unknown, headers: string[]) {
  if (!Array.isArray(value) || value.length !== headers.length) invalid('Map or skip every source column.');
  const used = new Set<CatalogField>();
  return value.map(field => {
    if (field === null) return null;
    if (!catalogFields.some(key => key===field) || used.has(field)) invalid('Each destination field can be mapped only once.');
    used.add(field);
    return field as CatalogField;
  });
}
function send(response: Response,data: unknown,status=200) { response.status(status).json({ ok:true,data }); }

export function createOfferingsRouter(db: DatabaseSync) {
  const router=Router();
  const parse=json({limit:'1mb'});
  router.use('/offerings',(request,response,next) => {
    if (request.method==='GET' || request.method==='HEAD') return next();
    if (!request.is('application/json')) return next(new ApiError(415,'JSON_REQUIRED','Use an application/json request.'));
    parse(request,response,error => error ? next(new ApiError(error.status===413 ? 413 : 400,'INVALID_JSON','Invalid or oversized request body.')) : next());
  });
  function workspaceId() {
    const existing=getWorkspace(db);
    if (!existing) throw new ApiError(404,'OFFERING_NOT_FOUND','No catalog exists.');
    return existing.id;
  }
  function filtered(request: Request) {
    const q=request.query;
    const search=string(q.search,'Search').toLowerCase();
    const kind=choice(string(q.kind,'Type'),['',...offeringKinds],'type');
    const category=string(q.category,'Category',250);
    const status=choice(string(q.status,'Availability'),['',...offeringStatuses,'out-of-stock'],'availability');
    const sort=choice(string(q.sort,'Sort')||'name',['name','code','price','updatedAt'],'sort') as 'name'|'code'|'price'|'updatedAt';
    const direction=choice(string(q.direction,'Direction')||'asc',['asc','desc'],'direction');
    const page=integer(Number(string(q.page,'Page')||1),'page',1,100000);
    const workspace=getWorkspace(db);
    const all=workspace ? catalogRecords(db,workspace.id) : [];
    const records=all.filter(item => (!kind || item.kind===kind) && (!category || item.category===category) &&
      (!status || (status==='available' ? item.purchasable : status==='out-of-stock' ? item.status==='available' && !item.purchasable : item.status===status))
      && (!search || [item.name,item.code,item.category,item.tags,item.description].some(value=>value.toLowerCase().includes(search))));
    records.sort((a,b)=>{
      const comparison=sort==='price' ? a.currency.localeCompare(b.currency) || (a.priceMinor ?? -1)-(b.priceMinor ?? -1) : a[sort].localeCompare(b[sort]);
      return (direction==='asc' ? comparison : -comparison) || a.id.localeCompare(b.id);
    });
    return {all,records,page};
  }
  router.get('/offerings',(request,response)=>{
    const {all,records,page}=filtered(request);
    const pages=Math.max(1,Math.ceil(records.length/10));
    const current=Math.min(page,pages);
    const available=all.filter(item=>item.purchasable).length;
    send(response,{records:records.slice((current-1)*10,current*10),total:all.length,available,unavailable:all.length-available,
      matched:records.length,page:current,pages,categories:[...new Set(all.map(item=>item.category).filter(Boolean))].sort()});
  });
  router.get('/offerings/template',(_request,response)=>response.attachment('journeyiq-offering-template.csv').type('text/csv').send(exportCsv(catalogFields,[])));
  router.get('/offerings/export',(request,response)=>response.attachment('journeyiq-offerings.csv').type('text/csv').send(exportCsv(catalogFields,filtered(request).records)));
  router.get('/offerings/eligible/:customerId',(request,response)=>{
    const day=string(request.query.asOf,'Date') || new Date().toISOString().slice(0,10);
    send(response,offeringEligibility(db,workspaceId(),request.params.customerId,dateValue(day)));
  });
  router.post('/offerings/import/columns',(request,response)=>{
    const {headers,rows}=uploaded(object(request.body));
    const result: ImportInspection<CatalogField>={ total:rows.length,suggested:suggest(headers),
      columns:headers.map((header,index)=>({header:header.slice(0,250),examples:rows.slice(0,10).filter(row=>!row.error)
        .map(row=>row.fields[index].trim().slice(0,100)).filter(Boolean).slice(0,2)})) };
    send(response,result);
  });
  function review(body: Record<string,unknown>,workspace?:string) {
    const {headers,rows}=uploaded(body);
    const mapping=mapped(body.mapping,headers);
    const codes=new Set<string>();
    const entries=rows.map((row):{result:ImportRow; input?:ReturnType<typeof catalogInput>}=>{
      const result:ImportRow={row:row.row,reference:'',name:'',error:row.error};
      if (row.error) return {result};
      const fields=Object.fromEntries(mapping.flatMap((field,index)=>field ? [[field,row.fields[index].trim()]] : []));
      result.name=fields.name?.slice(0,250) ?? '';
      result.reference=fields.code?.slice(0,250) ?? '';
      if (!fields.name || !fields.kind) return {result:{...result,missing:true,error:'Offering name and type are required.'}};
      try {
        const input=catalogInput(fields);
        const code=input.input.code.toLowerCase();
        if (code.includes(',')) invalid('Offering references cannot contain commas.');
        result.duplicate=Boolean(code && (codes.has(code) || (workspace && duplicateOffering(db,workspace,code))));
        if (!result.duplicate) {
          if (input.input.complementary || input.input.upgrades) {
            if (!workspace) invalid('Related offering references must already exist in the catalog.');
            relationshipTargets(db,workspace,'',input.input.complementary,'complementary');
            relationshipTargets(db,workspace,'',input.input.upgrades,'upgrade');
          }
          if (code) codes.add(code);
        }
        return {result,input};
      } catch (error) {
        if (!(error instanceof ApiError)) throw error;
        return {result:{...result,error:error.message}};
      }
    });
    const results=entries.map(entry=>entry.result);
    const invalidCount=results.filter(row=>row.error).length;
    const duplicates=results.filter(row=>row.duplicate).length;
    const preview:ImportPreview={rows:results,total:rows.length,valid:rows.length-invalidCount-duplicates,invalid:invalidCount,duplicates,
      missing:results.filter(row=>row.missing).length,unmapped:mapping.filter(field=>!field).length};
    return {entries,preview};
  }
  router.post('/offerings/import/preview',(request,response)=>send(response,review(object(request.body),getWorkspace(db)?.id).preview));
  router.post('/offerings/import',(request,response)=>{
    const body=object(request.body);
    if(body.confirm!==true || typeof body.skipInvalid!=='boolean' || typeof body.skipDuplicates!=='boolean') invalid('Confirm the import and review which rows to skip.');
    const summary:ImportSummary=atomic(db,()=>{
      const workspace=getWorkspace(db);
      const {entries,preview}=review(body,workspace?.id);
      if(preview.invalid && !body.skipInvalid) invalid('Correct invalid rows or explicitly skip them.');
      if(preview.duplicates && !body.skipDuplicates) throw new ApiError(409,'DUPLICATE_OFFERING','Explicitly skip duplicates or correct them.');
      if(preview.valid) {
        const target=workspace ?? getWorkspace(db,true)!;
        for(const entry of entries) if(entry.input && !entry.result.duplicate) saveOffering(db,target.id,entry.input);
      }
      return {imported:preview.valid,skipped:preview.invalid+preview.duplicates,invalid:preview.invalid,duplicates:preview.duplicates,failed:0};
    });
    send(response,summary,201);
  });
  router.post('/offerings',(request,response)=>{
    const values=catalogInput(request.body);
    send(response,atomic(db,()=>saveOffering(db,getWorkspace(db,true)!.id,values)),201);
  });
  router.get('/offerings/:id',(request,response)=>send(response,catalogDetail(db,workspaceId(),request.params.id)));
  router.put('/offerings/:id',(request,response)=>{
    const id=request.params.id;
    const values=catalogInput(request.body);
    send(response,atomic(db,()=>{
      const workspace=workspaceId();
      checkEditRevision(request.body,findOffering(db,workspace,id).revision,Boolean(response.locals.demo));
      return saveOffering(db,workspace,values,id,true);
    }));
  });
  router.post('/offerings/:id/archive',(request,response)=>{
    if(object(request.body).confirm!==true) invalid('Confirm archiving this offering.');
    const id=request.params.id;
    send(response,atomic(db,()=>{
      const workspace=workspaceId();
      checkEditRevision(request.body,findOffering(db,workspace,id).revision,Boolean(response.locals.demo));
      db.prepare(`UPDATE offerings SET archived_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP,revision=revision+1
        WHERE workspace_id=? AND id=? AND archived_at IS NULL`).run(workspace,id);
      return findOffering(db,workspace,id);
    }));
  });
  return router;
}
