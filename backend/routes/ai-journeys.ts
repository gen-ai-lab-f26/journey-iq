import { createHash, randomUUID } from 'node:crypto';
import { Router, json, type RequestHandler } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { journeyProgressMime, type JourneyDraft, type JourneyStep, type JourneyTarget, type JourneyRequest, type JourneyProgress } from '../../shared/journeys.ts';
import { audienceContext, prepareCrmContext } from '../src/ai/crm-context.ts';
import { prepareFictionalContext } from '../src/ai/context.ts';
import { geminiDeadlineMs, type JourneyProvider, type TokenUsage } from '../src/ai/provider.ts';
import { readJourneyRequest, validateJourney } from '../src/ai/schema.ts';
import { atomic, getWorkspace } from '../src/customer-store.ts';
import { ApiError, validateEmptyRequest } from '../src/http.ts';

export function createAiJourneysRouter(db: DatabaseSync, provider: JourneyProvider) {
  const router = Router();
  const workspaceId = () => {
    const workspace = getWorkspace(db);
    if (!workspace) throw new ApiError(422, 'AI_CONTEXT_MISSING', 'Open a Team Workspace before generating a draft.');
    return workspace.id;
  };
  router.use('/ai/journeys', (_request, response, next) => {
    if (!response.locals.demo || !(response.locals.demo.local || response.locals.demo.edge || response.locals.demo.session)) {
      next(new ApiError(404, 'NOT_FOUND', 'This endpoint does not exist.'));
      return;
    }
    next();
  });
  router.get('/ai/journeys', validateEmptyRequest, (_request, response) => {
    const rows = db.prepare('SELECT draft_json FROM ai_journey_drafts WHERE workspace_id=? AND archived_at IS NULL ORDER BY created_at DESC, rowid DESC LIMIT 20').all(workspaceId());
    response.json({ ok: true, data: rows.map(row => JSON.parse(String(row.draft_json))) });
  });
  router.get('/ai/journeys/audience', (request,response) => {
    const {type,id}=request.query;
    if ((type!=='customer' && type!=='segment') || typeof id!=='string' || !/^[\w-]{1,100}$/.test(id) || Object.keys(request.query).length!==2) {
      throw new ApiError(400,'AI_INVALID_AUDIENCE','Select a customer or segment.');
    }
    response.json({ok:true,data:audienceContext(db,workspaceId(),{type,id} as JourneyTarget).summary});
  });
  const findDraft=(workspace:string,id:string)=>{
    const row=db.prepare('SELECT draft_json,revision FROM ai_journey_drafts WHERE workspace_id=? AND id=? AND archived_at IS NULL').get(workspace,id);
    if (!row) throw new ApiError(404,'AI_DRAFT_NOT_FOUND','This draft is no longer available.');
    return {...JSON.parse(String(row.draft_json)),revision:Number(row.revision)} as JourneyDraft;
  };
  const plainSteps=(draft:JourneyDraft):JourneyStep[]=>draft.steps.map(({id,number,validation,...step})=>{
    void id; void number; void validation;
    return step;
  });
  const content=(draft:JourneyDraft,steps:JourneyStep[])=>({
    title:draft.title,objective:draft.objective,audienceSummary:draft.audienceSummary,insights:draft.insights,
    strategy:draft.strategy,nextAction:draft.nextAction,steps,assumptions:draft.assumptions,
    missingInformation:draft.missingInformation,warnings:draft.warnings,
  });
  const parseJson = json({ limit: '10kb' });
  const readJson: RequestHandler = (request, response, next) => {
    parseJson(request, response, error => {
      if (error) next(new ApiError(error.status === 413 ? 413 : 400,'AI_INVALID_INPUT','Provide a valid, small JSON request.'));
      else next();
    });
  };
  router.put('/ai/journeys/:id',readJson,(request,response)=>{
    const workspace=workspaceId();
    const {id}=request.params;
    if(typeof id!=='string') throw new ApiError(400,'AI_INVALID_EDIT','Select a draft to edit.');
    const stored=findDraft(workspace,id);
    if (!stored.configuration?.audience) throw new ApiError(422,'AI_LEGACY_DRAFT','Previous fictional previews can be viewed. Generate a new CRM draft to edit.');
    const body=request.body;
    if (!body || body.revision!==stored.revision) throw new ApiError(409,'AI_STALE_DRAFT','This draft changed. Reopen it before saving.');
    if (!Array.isArray(body.steps) || !body.steps.length || body.steps.length>5) throw new ApiError(422,'AI_INVALID_EDIT','Keep at least one step.');
    const steps=body.steps.map((edit:unknown)=>{
      if (!edit || typeof edit!=='object' || !('id' in edit) || !('day' in edit) || !('subject' in edit) || !('message' in edit) ||
          Object.keys(edit).some(key=>!['id','day','subject','message'].includes(key))) {
        throw new ApiError(422,'AI_INVALID_EDIT','Supply a valid step, send day, subject, and message.');
      }
      const step=stored.steps.find(row=>row.id===edit.id);
      if(!step) throw new ApiError(422,'AI_INVALID_EDIT','The selected step is unavailable.');
      return { id:step.id,day:edit.day,subject:edit.subject,message:edit.message };
    }) as {id:string;day:number;subject:string;message:string}[];
    if (new Set(steps.map(step=>step.id)).size!==steps.length) throw new ApiError(422,'AI_INVALID_EDIT','A step can only be saved once.');
    const updated=steps.map(edit=>({...plainSteps(stored)[stored.steps.findIndex(step=>step.id===edit.id)],day:edit.day,subject:edit.subject,message:edit.message}));
    const current=prepareCrmContext(db,workspace,stored.configuration);
    const valid=validateJourney(JSON.stringify(content(stored,updated)),stored.configuration,current.eligible,current.minimumGap,true);
    const draft:JourneyDraft={...stored,revision:(stored.revision??1)+1,
      steps:valid.steps.map((step,index)=>({...step,id:steps[index].id,number:index+1,validation:'requires-human-review'}))};
    db.prepare('UPDATE ai_journey_drafts SET draft_json=?,revision=? WHERE workspace_id=? AND id=?')
      .run(JSON.stringify(draft),draft.revision!,workspace,draft.id);
    response.json({ok:true,data:draft});
  });
  router.post('/ai/journeys/:id/:action',readJson,(request,response)=>{
    const {id,action}=request.params;
    if(typeof id!=='string') throw new ApiError(400,'AI_INVALID_EDIT','Select a valid draft.');
    const workspace=workspaceId();
    const result=atomic(db,()=>{
      const stored=findDraft(workspace,id);
      if(request.body?.revision!==stored.revision) throw new ApiError(409,'AI_STALE_DRAFT','Reopen the current draft.');
      if(action==='archive' && request.body?.confirm===true) {
        db.prepare('UPDATE ai_journey_drafts SET archived_at=CURRENT_TIMESTAMP WHERE workspace_id=? AND id=?').run(workspace,id);
        return {id,archived:true};
      }
      if(action!=='duplicate' || !stored.configuration?.audience) throw new ApiError(422,'AI_INVALID_EDIT','This draft action is unavailable.');
      const current=prepareCrmContext(db,workspace,stored.configuration);
      validateJourney(JSON.stringify(content(stored,plainSteps(stored))),stored.configuration,current.eligible,current.minimumGap,true);
      const draft={...stored,id:randomUUID(),title:stored.title.slice(0,380)+' (copy)',revision:1};
      const requestId=randomUUID();
      db.prepare(`INSERT INTO ai_journey_requests (workspace_id,id,fingerprint,provider,model,started_at,status)
        VALUES (?,?,'manual-copy',?,'local-copy',?,'copied')`).run(workspace,requestId,draft.provider,Date.now());
      db.prepare('INSERT INTO ai_journey_drafts (workspace_id,id,request_id,draft_json) VALUES (?,?,?,?)')
        .run(workspace,draft.id,requestId,JSON.stringify(draft));
      return draft;
    });
    response.json({ok:true,data:result});
  });
  router.post('/ai/journeys/generate',readJson,async (request, response) => {
    if (Object.keys(request.query).length) throw new ApiError(400, 'AI_INVALID_INPUT', 'Query parameters are unsupported.');
    const supplied=readJourneyRequest(request.body);
    const workspace = workspaceId();
    const base=supplied.regenerate ? findDraft(workspace,supplied.regenerate.draftId) : undefined;
    const stepIndex=base?.steps.findIndex(row=>row.id===supplied.regenerate?.stepId);
    if (base && (!base.configuration?.audience || base.revision!==supplied.regenerate?.revision || stepIndex===undefined || stepIndex<0)) {
      throw new ApiError(409,'AI_STALE_DRAFT','Reopen the latest draft before regenerating this step.');
    }
    const input:JourneyRequest=base?.configuration ? {...base.configuration,regenerate:supplied.regenerate} : supplied;
    const {regenerate,...configuration}=input;
    const id = request.get('Idempotency-Key');
    if (!id || !/^[\da-f-]{36}$/i.test(id)) throw new ApiError(400, 'AI_REQUEST_ID', 'A generation request ID is required.');
    const fingerprint = createHash('sha256').update(JSON.stringify([input.scenario,input.objective,input.channel,input.duration,input.tone,input.audience?.type,input.audience?.id,input.frequency,input.instruction,regenerate?.draftId,regenerate?.stepId])).digest('hex');
    const existing = db.prepare(`SELECT r.fingerprint,d.draft_json FROM ai_journey_requests r LEFT JOIN ai_journey_drafts d
      ON d.workspace_id=r.workspace_id AND d.request_id=r.id WHERE r.workspace_id=? AND r.id=?`).get(workspace,id);
    if (existing) {
      if (existing.fingerprint === fingerprint && existing.draft_json) {
        response.json({ ok: true, data: JSON.parse(String(existing.draft_json)) });
        return;
      }
      throw new ApiError(409, 'AI_DUPLICATE', 'This generation request has already been used.');
    }
    provider.check();
    const crm=input.audience || provider.name==='gemini' ? prepareCrmContext(db,workspace,input) : undefined;
    const context=crm ?? prepareFictionalContext(input);
    const started = Date.now();
    atomic(db, () => {
      const counts = db.prepare(`SELECT count(*) AS day, min(started_at) AS firstToday,
        count(*) FILTER (WHERE started_at>?) AS minute, min(started_at) FILTER (WHERE started_at>?) AS firstThisMinute,
        count(*) FILTER (WHERE (started_at>? AND fingerprint=?) OR (started_at>? AND status='pending')) AS duplicates
        FROM ai_journey_requests WHERE workspace_id=? AND provider=? AND status<>'copied' AND started_at>?`)
        .get(started-60000,started-60000,started-15000,fingerprint,started-geminiDeadlineMs-2000,workspace,provider.name,started-86400000)!;
      if (Number(counts.duplicates)) throw new ApiError(409, 'AI_DUPLICATE', 'A recent generation is already in progress or used the same settings.');
      const dayLimited=Number(counts.day)>=10;
      const minuteLimited=Number(counts.minute)>=2;
      if (dayLimited || minuteLimited) {
        const next=Math.max(dayLimited ? Number(counts.firstToday)+86400000 : 0,
          minuteLimited ? Number(counts.firstThisMinute)+60000 : 0);
        response.set('Retry-After',String(Math.max(1,Math.ceil((next-started)/1000))));
        throw new ApiError(429,'AI_WORKSPACE_LIMIT',dayLimited
          ? 'The Team Workspace has used all 10 generation attempts for its rolling 24-hour window.'
          : 'The Team Workspace allows two generation attempts per minute.');
      }
      db.prepare(`INSERT INTO ai_journey_requests (workspace_id,id,fingerprint,provider,model,started_at,status)
        VALUES (?,?,?,?,?,?,'pending')`).run(workspace,id,fingerprint,provider.name,provider.model,started);
    });
    const streamed=request.get('Accept')===journeyProgressMime;
    const emit=(event:JourneyProgress)=>{
      if (!streamed || response.destroyed) return;
      response.write(JSON.stringify(event)+'\n');
      response.flush?.();
    };
    if (streamed) response.status(200).type(journeyProgressMime).set('Cache-Control','no-store');
    let usage: TokenUsage = {};
    const finish = (status: string) => db.prepare(`UPDATE ai_journey_requests SET status=?,input_tokens=?,output_tokens=?,
      thinking_tokens=?,cached_tokens=?,duration_ms=? WHERE workspace_id=? AND id=?`).run(status,
      usage.input ?? null, usage.output ?? null, usage.thinking ?? null, usage.cached ?? null, Date.now()-started,workspace,id);
    try {
      emit({stage:'provider'});
      const result = await provider.generate(context.input);
      usage = result.usage;
      if (!result.text) throw new ApiError(502, result.status ?? 'AI_INCOMPLETE', 'Gemini did not return a complete draft. Try a different objective or shorter duration.');
      emit({stage:'validation'});
      const current=crm ? prepareCrmContext(db,workspace,input) : context;
      let draft=validateJourney(result.text,input,current.eligible,current.minimumGap,Boolean(base));
      if (base && stepIndex!==undefined && stepIndex>=0) {
        if(findDraft(workspace,base.id).revision!==base.revision) throw new ApiError(409,'AI_STALE_DRAFT','This draft changed while Gemini was working.');
        if(draft.steps.length!==1) throw new ApiError(502,'AI_INVALID_STRUCTURE','Gemini returned more than one replacement step.');
        const steps=plainSteps(base);
        steps[stepIndex]={...draft.steps[0],day:steps[stepIndex].day};
        draft=validateJourney(JSON.stringify(content(base,steps)),input,current.eligible,current.minimumGap,true);
      }
      const stored: JourneyDraft = { ...draft, id: randomUUID(), provider: provider.name, scenario: 'fictional', status: 'draft', revision:1,
        ...(crm ? {configuration,audienceName:crm.summary.name,firstName:crm.firstName,offeringLabels:crm.offeringLabels}:{}),
        humanReview: 'Verify claims, assumptions, suggested timing, factual accuracy, and marketing copy before any use.',
        steps: draft.steps.map((step,index) => ({ ...step, id: randomUUID(), number:index+1, validation:'requires-human-review' })),
      };
      atomic(db, () => {
        db.prepare('INSERT INTO ai_journey_drafts (workspace_id,id,request_id,draft_json) VALUES (?,?,?,?)')
          .run(workspace,stored.id,id,JSON.stringify(stored));
        finish('complete');
      });
      if (streamed) {
        emit({result:{ok:true,data:stored}});
        response.end();
      } else response.status(201).json({ ok: true, data: stored });
    } catch (error) {
      finish(error instanceof ApiError ? error.code : 'AI_INTERNAL');
      if (!streamed) throw error;
      const failure=error instanceof ApiError ? error : new ApiError(500,'AI_INTERNAL','JourneyIQ could not complete generation.');
      emit({result:{ok:false,error:{code:failure.code,message:failure.message}}});
      response.end();
    }
  });
  return router;
}
