import { createHash, randomUUID } from 'node:crypto';
import { Router, json, type RequestHandler } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { reviewChecks, type Campaign } from '../../shared/campaigns.ts';
import type { JourneyDraft } from '../../shared/journeys.ts';
import { prepareCrmContext } from '../src/ai/crm-context.ts';
import { validateJourney } from '../src/ai/schema.ts';
import { exportCsv } from '../src/customer-csv.ts';
import { atomic, getWorkspace } from '../src/customer-store.ts';
import { ApiError } from '../src/http.ts';

const invalid=(message:string)=>new ApiError(422,'CAMPAIGN_INVALID',message);
function identifier(value:unknown) {
  if(typeof value!=='string' || !/^[\w-]{1,100}$/.test(value)) throw invalid('Select a valid record.');
  return value;
}
function nameOf(value:unknown) {
  if(typeof value!=='string' || !value.trim() || value.trim().length>120) throw invalid('Enter a campaign name of 1 to 120 characters.');
  return value.trim();
}

export function createCampaignsRouter(db:DatabaseSync) {
  const router=Router();
  const workspace=()=> {
    const value=getWorkspace(db);
    if(!value) throw new ApiError(404,'WORKSPACE_NOT_FOUND','Open a workspace first.');
    return value.id;
  };
  const get=(ws:string,id:string)=>{
    const row=db.prepare(`SELECT c.id,c.name,c.archived_at AS archived,p.revision,p.plan_json AS plan,
      p.status,p.approved_by AS approvedBy,p.approved_at AS approvedAt,p.exported_at AS exportedAt,p.approval_fingerprint AS fingerprint,
      p.review_fingerprint AS reviewFingerprint
      FROM campaigns c JOIN campaign_plans p ON p.workspace_id=c.workspace_id AND p.campaign_id=c.id
      WHERE c.workspace_id=? AND c.id=? AND c.deleted_at IS NULL ORDER BY p.revision DESC LIMIT 1`).get(ws,id);
    if(!row) throw new ApiError(404,'CAMPAIGN_NOT_FOUND','Campaign was not found.');
    return {id:String(row.id),name:String(row.name),revision:Number(row.revision),archived:Boolean(row.archived),
      status:(row.archived?'archived':row.status) as Campaign['status'],plan:JSON.parse(String(row.plan)) as JourneyDraft,
      approvedBy:row.approvedBy as string|null,approvedAt:row.approvedAt as string|null,exportedAt:row.exportedAt as string|null,
      fingerprint:row.fingerprint as string|null,reviewFingerprint:row.reviewFingerprint as string|null};
  };
  const check=(ws:string,draft:JourneyDraft)=>{
    if(!draft.configuration?.audience) throw invalid('Use a CRM journey draft with a verified audience.');
    const current=prepareCrmContext(db,ws,draft.configuration);
    const {title,objective,audienceSummary,insights,strategy,nextAction,assumptions,missingInformation,warnings}=draft;
    const steps=draft.steps.map(({id,number,validation,...step})=>{void id;void number;void validation;return step;});
    validateJourney(JSON.stringify({title,objective,audienceSummary,insights,strategy,nextAction,steps,assumptions,missingInformation,warnings}),
      draft.configuration,current.eligible,current.minimumGap,true);
    const audienceFingerprint=createHash('sha256').update(JSON.stringify([
      current.summary.membershipKey,current.minimumGap,current.offeringLabels,current.summary.permittedChannels,
      current.summary.name,current.firstName,
    ])).digest('hex');
    return {fingerprint:audienceFingerprint,plan:{...draft,audienceName:current.summary.name,firstName:current.firstName,offeringLabels:current.offeringLabels}};
  };
  const view=(ws:string,id:string):Campaign=>{
    const {archived,fingerprint,reviewFingerprint,...row}=get(ws,id);
    void archived;
    try {
      const fresh=check(ws,row.plan);
      const expected=fingerprint??reviewFingerprint;
      if(expected && expected!==fresh.fingerprint) return {...row,validation:{ok:false,message:'Audience or eligibility changed. Review the current audience again.'}};
      return {...row,plan:fresh.plan,validation:{ok:true,message:'Current consent, offering eligibility, timing, and frequency checks passed.'}};
    } catch(error) {
      return {...row,validation:{ok:false,message:error instanceof ApiError?error.message:'Validation could not complete.'}};
    }
  };
  const note=(ws:string,id:string,event:string)=>db.prepare('INSERT INTO activity_history(workspace_id,id,event_type,details_json) VALUES (?,?,?,?)')
    .run(ws,randomUUID(),event,JSON.stringify({campaignId:id}));
  const insert=(ws:string,id:string,revision:number,plan:JourneyDraft)=>db.prepare(
    'INSERT INTO campaign_plans(workspace_id,campaign_id,revision,plan_json) VALUES (?,?,?,?)'
  ).run(ws,id,revision,JSON.stringify(plan));
  const create=(ws:string,name:string,plan:JourneyDraft)=>{
    const id=randomUUID();
    db.prepare('INSERT INTO campaigns(workspace_id,id,name) VALUES (?,?,?)').run(ws,id,name);
    insert(ws,id,1,plan);note(ws,id,'campaign_created');
    return id;
  };
  const send=(res:import('express').Response,data:unknown,status=200)=>res.status(status).json({ok:true,data});
  const parser=json({limit:'16kb'});
  const readJson:RequestHandler=(req,res,next)=>parser(req,res,error=>error?next(new ApiError(400,'CAMPAIGN_INVALID','Provide a valid campaign request.')):next());

  router.get('/campaigns',(_req,res)=>{
    const ws=workspace();
    const rows=db.prepare(`SELECT c.id,c.name,c.created_at AS createdAt,
      CASE WHEN c.archived_at IS NOT NULL THEN 'archived' ELSE p.status END AS status
      FROM campaigns c JOIN campaign_plans p ON p.workspace_id=c.workspace_id AND p.campaign_id=c.id
      WHERE c.workspace_id=? AND c.deleted_at IS NULL AND p.revision=(SELECT max(revision) FROM campaign_plans
        WHERE workspace_id=c.workspace_id AND campaign_id=c.id) ORDER BY c.created_at DESC,c.id`).all(ws);
    send(res,rows);
  });
  router.get('/campaigns/:id',(req,res)=>send(res,view(workspace(),identifier(req.params.id))));
  router.post('/campaigns',readJson,(req,res)=>{
    const ws=workspace();
    const draftId=identifier(req.body?.draftId);
    const row=db.prepare('SELECT draft_json FROM ai_journey_drafts WHERE workspace_id=? AND id=? AND archived_at IS NULL').get(ws,draftId);
    if(!row) throw new ApiError(404,'AI_DRAFT_NOT_FOUND','Choose an active saved journey.');
    const plan=check(ws,JSON.parse(String(row.draft_json))).plan;
    const id=atomic(db,()=>create(ws,nameOf(req.body?.name),plan));
    send(res,view(ws,id),201);
  });
  router.put('/campaigns/:id',readJson,(req,res)=>{
    const ws=workspace(),id=identifier(req.params.id);
    atomic(db,()=>{
      const row=get(ws,id);
      if(row.archived || row.revision!==req.body?.revision) throw new ApiError(409,'CAMPAIGN_STALE','Reopen the current active revision.');
      if(!Array.isArray(req.body?.steps) || req.body.steps.length!==row.plan.steps.length) throw invalid('Edit the existing steps and keep the original audience.');
      const steps=row.plan.steps.map((step,index)=>{
        const edit=req.body.steps[index];
        if(!edit || edit.id!==step.id || !Number.isInteger(edit.day) || typeof edit.subject!=='string' || typeof edit.message!=='string') throw invalid('Supply day, subject, and message for each step.');
        return {...step,day:edit.day,subject:edit.subject,message:edit.message};
      });
      const plan=check(ws,{...row.plan,steps}).plan;
      db.prepare('UPDATE campaigns SET name=? WHERE workspace_id=? AND id=?').run(nameOf(req.body?.name),ws,id);
      insert(ws,id,row.revision+1,plan);note(ws,id,'campaign_edited');
    });
    send(res,view(ws,id));
  });
  router.post('/campaigns/:id/:action',readJson,(req,res)=>{
    const ws=workspace(),id=identifier(req.params.id),action=req.params.action;
    const result=atomic(db,()=>{
      const row=get(ws,id);
      if(row.revision!==req.body?.revision) throw new ApiError(409,'CAMPAIGN_STALE','Reopen the current campaign revision.');
      if(action==='duplicate') return {id:create(ws,nameOf(req.body?.name),check(ws,row.plan).plan)};
      if(action==='archive' || action==='delete') {
        if(req.body?.confirm!==true) throw invalid('Confirm this campaign action.');
        if(action==='archive') db.prepare('UPDATE campaigns SET archived_at=CURRENT_TIMESTAMP WHERE workspace_id=? AND id=?').run(ws,id);
        else db.prepare('UPDATE campaigns SET deleted_at=CURRENT_TIMESTAMP WHERE workspace_id=? AND id=?').run(ws,id);
        note(ws,id,'campaign_'+(action==='archive'?'archived':'deleted'));
        return {id,deleted:action==='delete'};
      }
      if(row.archived) throw invalid('Archived campaigns cannot be changed or exported.');
      const checked=check(ws,row.plan);
      if(action==='review' && (row.status==='draft' || row.status==='in_review')) {
        db.prepare("UPDATE campaign_plans SET status='in_review',review_fingerprint=? WHERE workspace_id=? AND campaign_id=? AND revision=?").run(checked.fingerprint,ws,id,row.revision);
        note(ws,id,'campaign_in_review');return {id};
      }
      if(action==='approve' && row.status==='in_review') {
        if(row.reviewFingerprint!==checked.fingerprint) throw new ApiError(409,'CAMPAIGN_REVIEW_STALE','Audience or eligibility changed. Submit the current campaign for a fresh review.');
        if(!Array.isArray(req.body?.checks) || !reviewChecks.every(item=>req.body.checks.includes(item))) throw invalid('Confirm every human review check before approval.');
        const tokenAccount:unknown=res.locals.demo?.session?.account;
        const reviewer=typeof tokenAccount==='string'?tokenAccount:nameOf(req.body?.reviewer);
        db.prepare(`UPDATE campaign_plans SET status='approved',approved_by=?,approved_at=CURRENT_TIMESTAMP,approval_fingerprint=?
          WHERE workspace_id=? AND campaign_id=? AND revision=?`).run(reviewer,checked.fingerprint,ws,id,row.revision);
        note(ws,id,'campaign_approved');return {id};
      }
      if(action==='export') {
        if(!['approved','exported'].includes(row.status) || row.fingerprint!==checked.fingerprint) throw new ApiError(409,'CAMPAIGN_APPROVAL_REQUIRED','The current valid revision needs human approval before export.');
        const format=req.body?.format;
        if(format!=='csv' && format!=='json') throw invalid('Choose CSV or JSON.');
        db.prepare(`UPDATE campaign_plans SET status='exported',exported_at=CURRENT_TIMESTAMP
          WHERE workspace_id=? AND campaign_id=? AND revision=?`).run(ws,id,row.revision);
        note(ws,id,'campaign_exported');return {id,format,name:row.name,plan:checked.plan,approvedAt:row.approvedAt,approvedBy:row.approvedBy,revision:row.revision};
      }
      throw new ApiError(409,'CAMPAIGN_TRANSITION','This action is unavailable for the current status.');
    });
    if(result.format && result.plan && result.name) {
      if(result.format==='json') {
        res.attachment('campaign-plan.json').json({...result,status:'exported',delivery:'Manual handoff only'});
        return;
      }
      const fields=['Campaign','Audience','Objective','Day','Channel','Subject','Message','Offerings','Reasoning','Follow-up'] as const;
      const {plan}=result;
      const render=(text:string)=>text.replaceAll('{{first_name}}',plan.firstName||'there');
      res.attachment('campaign-plan.csv').send(exportCsv(fields,plan.steps.map(step=>({
        Campaign:result.name,Audience:plan.audienceName??plan.audienceSummary,Objective:plan.objective,Day:String(step.day),Channel:step.channel,
        Subject:render(step.subject),Message:render(step.message),Offerings:step.offeringIds.map(key=>plan.offeringLabels?.[key]??key).join(', '),
        Reasoning:step.reasoning,'Follow-up':step.followUp,
      }))));
      return;
    }
    send(res,result.deleted?result:view(ws,result.id));
  });
  return router;
}
