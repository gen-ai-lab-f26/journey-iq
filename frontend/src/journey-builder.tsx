import { useEffect, useRef, useState } from 'react';
import { LoaderCircle } from 'lucide-react';
import { Link, useSearchParams } from 'react-router';
import type { ApiResponse } from '../../shared/api.ts';
import { journeyInstructions, journeyObjectives, journeyProgressMime, journeyTones, offeringObjectives, type JourneyProgress, type AudienceIntelligence, type JourneyDraft, type JourneyRequest, type JourneyTarget } from '../../shared/journeys.ts';
import type { WorkspacePreferences, WorkspaceView } from '../../shared/workspace.ts';
import { Alert, Badge, Card, Empty, Field, Heading, enumLabel } from './ui.tsx';

const api='/api/ai';
const initial:JourneyRequest={scenario:'fictional',objective:'retention',channel:'email',duration:14,tone:'helpful',frequency:3};
type Access={unlocked:boolean;canUnlock:boolean};

async function send<T>(path:string,options?:RequestInit,progress?:(stage:'provider'|'validation')=>void) {
  const timeout=AbortSignal.timeout(30000);
  let response: Response;
  try { response=await fetch(api+path,{...options,signal:options?.signal ? AbortSignal.any([options.signal,timeout]) : timeout}); }
  catch (error) {
    if (options?.signal?.aborted) throw error;
    throw new Error(timeout.aborted
      ? 'The connection timed out. Check Saved drafts before submitting again.'
      : 'The site could not reach JourneyIQ. Reopen the current public link or try localhost.');
  }
  if (response.status===204) return undefined as T;
  if (progress && response.headers.get('content-type')?.includes(journeyProgressMime) && response.body) {
    const reader=response.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer='';
    try {
      while(true) {
        const {value,done}=await reader.read();
        if(done) break;
        buffer+=value;
        let newline=buffer.indexOf('\n');
        while(newline>=0) {
          const event=JSON.parse(buffer.slice(0,newline)) as JourneyProgress;
          buffer=buffer.slice(newline+1);
          if('stage' in event) progress(event.stage);
          else if(event.result.ok) return event.result.data as T;
          else throw new Error(event.result.error.message);
          newline=buffer.indexOf('\n');
        }
      }
    } catch(error) {
      if(timeout.aborted) throw new Error('Generation timed out. Check Saved drafts before retrying manually.');
      if(error instanceof SyntaxError || error instanceof TypeError) throw new Error('The generation connection ended early. Check Saved drafts before retrying manually.');
      throw error;
    } finally {
      await reader.cancel().catch(()=>{});
    }
    throw new Error('Generation ended without returning a result. Check Saved drafts before retrying.');
  }
  if (!response.headers.get('content-type')?.includes('application/json')) {
    throw new Error(response.status>=500
      ? `The shared tunnel or app server returned HTTP ${response.status}. Try localhost or refresh the current link.`
      : `The site returned an unexpected response (HTTP ${response.status}). Refresh the current link before retrying.`);
  }
  let payload:ApiResponse<T>;
  try { payload=await response.json(); }
  catch { throw new Error('The connection ended before JourneyIQ returned a complete response. Check Saved drafts before retrying.'); }
  if(!payload.ok) {
    const retryAfter=Number(response.headers.get('Retry-After'));
    const next=payload.error.code==='AI_WORKSPACE_LIMIT' && retryAfter>0
      ? ` Try again after ${new Date(Date.now()+retryAfter*1000).toLocaleString([],{
        month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short',
      })}.` : '';
    throw new Error(payload.error.message+next);
  }
  return payload.data;
}

function json(method:string,data:unknown,id?:string):RequestInit {
  return {method,headers:{'Content-Type':'application/json',...(id?{'Idempotency-Key':id}:{})},body:JSON.stringify(data)};
}
const errorText=(error:unknown)=>error instanceof Error?error.message:'JourneyIQ could not complete this request.';

export function JourneyBuilder({data}:{data:WorkspaceView}) {
  const [params]=useSearchParams();
  const [audience,setAudience]=useState<JourneyTarget>({type:params.has('segment')?'segment':'customer',id:params.get('segment')??''});
  const [settings,setSettings]=useState(initial);
  const [audienceInfo,setAudienceInfo]=useState<{target:JourneyTarget;details:AudienceIntelligence}>();
  const intelligence=audienceInfo?.target===audience ? audienceInfo.details : undefined;
  const [progress,setProgress]=useState('Checking audience and campaign requirements…');
  const [elapsed,setElapsed]=useState(0);
  const [generationFailed,setGenerationFailed]=useState(false);
  const [audienceError,setAudienceError]=useState('');
  const [access,setAccess]=useState<Access>();
  const [code,setCode]=useState('');
  const [drafts,setDrafts]=useState<JourneyDraft[]>([]);
  const [draft,setDraft]=useState<JourneyDraft>();
  const [active,setActive]=useState<'generate'|'save'|'unlock'>();
  const [error,setError]=useState('');
  const [status,setStatus]=useState('');
  const [previous,setPrevious]=useState(false);
  const [dirty,setDirty]=useState(false);
  const lock=useRef(false);

  useEffect(()=>{
    const controller=new AbortController();
    for(const get of [
      fetch('/api/workspace-preferences',{signal:controller.signal}).then(response=>response.json() as Promise<ApiResponse<WorkspacePreferences>>).then(payload=>{
        if(payload.ok) setSettings(current=>({...current,tone:payload.data.tone,duration:payload.data.defaultDuration,frequency:payload.data.minimumGap,channel:payload.data.channels[0]??current.channel}));
      }),
      send<Access>('/access',{signal:controller.signal}).then(setAccess),
      send<JourneyDraft[]>('/journeys',{signal:controller.signal}).then(setDrafts),
    ]) void get.catch(problem=>{if(!controller.signal.aborted)setError(errorText(problem));});
    return ()=>controller.abort();
  },[]);
  useEffect(()=>{
    const controller=new AbortController();
    let request:AbortController|undefined;
    const refresh=()=>{
      request?.abort();
      const current=new AbortController();
      request=current;
      setAudienceError('');
      setAudienceInfo(undefined);
      if(audience.id) void send<AudienceIntelligence>('/journeys/audience?'+new URLSearchParams(audience),{signal:current.signal})
        .then(details=>{if(!current.signal.aborted)setAudienceInfo({target:audience,details});})
        .catch(problem=>{if(!current.signal.aborted)setAudienceError(errorText(problem));});
    };
    refresh();
    window.addEventListener('focus',refresh,{signal:controller.signal});
    return ()=>{request?.abort();controller.abort();};
  },[audience]);

  useEffect(()=>{
    if(active!=='generate') return;
    const started=performance.now();
    const timer=window.setInterval(()=>setElapsed(Math.floor((performance.now()-started)/1000)),250);
    return ()=>window.clearInterval(timer);
  },[active]);

  const updateDraft=(saved:JourneyDraft)=>{
    setDraft(saved); setPrevious(false); setDirty(false);
    setDrafts(current=>[saved,...current.filter(item=>item.id!==saved.id)]);
  };
  async function run(action:NonNullable<typeof active>,operation:()=>Promise<void>) {
    if(lock.current) return;
    lock.current=true;setActive(action);setError('');setStatus('');
    try { await operation(); }
    catch(problem) { setError(errorText(problem)); if(action==='generate') setGenerationFailed(true); }
    finally { lock.current=false;setActive(undefined); }
  }
  const generate=(input:JourneyRequest)=>run('generate',async()=>{
    setPrevious(Boolean(draft));
    setElapsed(0);
    setGenerationFailed(false);
    setProgress('Checking audience and campaign requirements…');
    const request=json('POST',input,crypto.randomUUID());
    const headers=new Headers(request.headers);
    headers.set('Accept',journeyProgressMime);
    const saved=await send<JourneyDraft>('/journeys/generate',{...request,headers},stage=>{
      setProgress(stage==='provider'?'Waiting for Gemini to draft the journey…':'Validating recommendations and saving the draft…');
    });
    updateDraft(saved);
    setStatus(input.regenerate?'Replacement saved as a new draft.':'Journey generated and saved as a draft.');
  });
  const choose=(id:string)=>{
    const saved=drafts.find(item=>item.id===id);
    setDraft(saved);setDirty(false);setPrevious(Boolean(saved));setError('');setStatus('');
    if(saved?.configuration?.audience){setSettings(saved.configuration);setAudience(saved.configuration.audience);}
  };
  const changeStep=(id:string,edit:Partial<{day:number;subject:string;message:string}>)=>{
    setDraft(value=>value && {...value,steps:value.steps.map(step=>step.id===id?{...step,...edit}:step)});
    setDirty(true);
  };
  const audienceHref=audience.type==='customer'?`/customers/${audience.id}`:`/segments/${audience.id}`;
  const gap=intelligence?.minimumGap??3;
  const validDuration=Number.isInteger(settings.duration)&&settings.duration>=7&&settings.duration<=30;
  const frequency=settings.frequency??NaN;
  const validFrequency=Number.isInteger(frequency)&&frequency>=gap&&frequency<settings.duration;
  const needsOffering=offeringObjectives.includes(settings.objective);
  const consented=intelligence?.consentedChannels?.includes(settings.channel)??intelligence?.permittedChannels.includes(settings.channel);
  const permitted=intelligence?.permittedChannels.includes(settings.channel);
  const audiencePending=audience.id && !intelligence && !audienceError;
  const audienceHint=audiencePending?'Checking audience information…':audienceError?'Reopen the page or choose the audience again.':'Select an audience first.';
  const readiness=[
    {label:'Customer or segment selected',ready:Boolean(audience.id),hint:'Choose a customer or segment above.'},
    {label:'Audience approved for AI generation',ready:intelligence?.approved,hint:intelligence?'Choose an approved AI sample customer or a segment made entirely of approved AI samples.':audienceHint,href:audience.id?audienceHref:undefined,link:'Open audience'},
    {label:'Marketing consent verified',ready:consented,hint:intelligence?`Every audience member needs recorded ${enumLabel(settings.channel)} consent. Select a consented channel or review their consent records.`:audienceHint,href:audience.id?audienceHref:undefined,link:'Review audience'},
    {label:'Communication channel permitted',ready:permitted,hint:intelligence?'Choose a channel enabled in workspace settings with consent for every member.':audienceHint,href:'/settings',link:'Open settings'},
    {label:'Eligible offerings approved for Gemini',ready:Boolean(intelligence?.generationOffers.length)||!needsOffering,hint:'This objective requires an eligible, approved sample offering. Check availability and eligibility or choose a different objective.',note:!needsOffering&&!intelligence?.generationOffers.length?'Optional for this objective.':undefined,href:'/offerings',link:'Open catalog'},
    {label:'Required campaign settings completed',ready:validDuration&&validFrequency,hint:validDuration?`Enter a minimum gap from ${gap} to ${settings.duration-1} days, or increase the duration to fit it.`:'Enter a journey duration from 7 to 30 days.'},
    {label:'Gemini access unlocked',ready:access?.unlocked,hint:access?.canUnlock?'Enter your team code in Unlock Gemini above.':access?'Open the Team Workspace from localhost or ask a teammate for access.':'Wait for the access check or reload this page.'},
  ];
  const canGenerate=readiness.every(item=>item.ready);
  const editAllowed=Boolean(access?.unlocked && draft?.configuration?.audience && draft.revision);
  const title=draft?.configuration?.audience ? 'Journey timeline' : 'Saved fictional preview';
  const personalize=(value:string)=>value.replaceAll('{{first_name}}',draft?.firstName || 'there');
  return <>
    <Heading title="AI Journey Builder" detail="Plan a multi-step journey and review it before use." />
    <div className="stack">
      {access?.canUnlock && !access.unlocked && <Card title="Unlock Gemini" detail="Use your reusable team code to generate or save drafts.">
        <form className="form-grid" onSubmit={event=>{
          event.preventDefault();
          void run('unlock',async()=>{
            await send<void>('/access',json('POST',{code:code.trim()}));
            setAccess(await send<Access>('/access'));setCode('');setStatus('Gemini is unlocked for this browser session.');
          });
        }}>
          <Field label="Private team code"><input className="field" type="password" autoComplete="off" required value={code} onChange={event=>setCode(event.target.value)}/></Field>
          <div><button className="button primary" disabled={Boolean(active)} type="submit">Unlock Gemini</button></div>
        </form>
      </Card>}
      <Card title="Journey configuration">
        <form onSubmit={event=>{event.preventDefault();if(canGenerate) void generate({...settings,audience});}}>
          <div className="form-grid">
            <Field label="Audience type"><select className="field" value={audience.type} onChange={event=>setAudience({type:event.target.value as JourneyTarget['type'],id:''})}>
              <option value="customer">Individual customer</option><option value="segment">Customer segment</option>
            </select></Field>
            <Field label={audience.type==='customer'?'Customer':'Segment'}><select className="field" required value={audience.id} onChange={event=>setAudience({...audience,id:event.target.value})}>
              <option value="">Select an audience</option>
              {(audience.type==='customer'?data.customers:data.segments).map(item=><option key={item.id} value={item.id}>{item.name??item.id}</option>)}
            </select></Field>
            <Field label="Campaign objective"><select className="field" value={settings.objective} onChange={event=>setSettings({...settings,objective:event.target.value as JourneyRequest['objective']})}>
              {journeyObjectives.map(value=><option value={value} key={value}>{enumLabel(value)}</option>)}
            </select></Field>
            <Field label="Communication channel"><select className="field" value={settings.channel} onChange={event=>setSettings({...settings,channel:event.target.value as JourneyRequest['channel']})}>
              <option value="email">Email</option><option value="sms">SMS</option>
            </select></Field>
            <Field label="Journey duration (days)"><input className="field" type="number" min={7} max={30} required value={settings.duration||''} onChange={event=>setSettings({...settings,duration:event.target.valueAsNumber})}/></Field>
            <Field label="Brand tone"><select className="field" value={settings.tone} onChange={event=>setSettings({...settings,tone:event.target.value as JourneyRequest['tone']})}>
              {journeyTones.map(value=><option value={value} key={value}>{enumLabel(value)}</option>)}
            </select></Field>
            <Field label="Minimum days between messages"><input className="field" type="number" required min={intelligence?.minimumGap??3} max={settings.duration-1} value={settings.frequency||''} onChange={event=>setSettings({...settings,frequency:event.target.valueAsNumber})}/></Field>
            <Field label="Optional business instruction"><select className="field" value={settings.instruction??''} onChange={event=>setSettings({...settings,instruction:(event.target.value||undefined) as JourneyRequest['instruction']})}>
              <option value="">No additional direction</option>{journeyInstructions.map(value=><option key={value} value={value}>{enumLabel(value)}</option>)}
            </select></Field>
          </div>
          {intelligence ? <section className="mt-3" aria-label="Audience intelligence">
            <h3>Audience intelligence</h3>
            <dl className="definition">
              <dt>Lifecycle</dt><dd>{intelligence.stages.map(enumLabel).join(', ')||'Unknown'} · {intelligence.size} {intelligence.size===1?'member':'members'}</dd>
              <dt>Recorded history</dt><dd>{intelligence.purchaseHistory}; {intelligence.interactions}</dd>
              <dt>Permitted channels</dt><dd>{intelligence.permittedChannels.map(enumLabel).join(', ')||'None with granted consent'}</dd>
              <dt>Recorded preferences</dt><dd>{intelligence.preferences.join(', ')||'None'}</dd>
              <dt>Eligible offerings</dt><dd>{intelligence.offers.map(offer=>offer.name).join(', ')||'None'}</dd>
              <dt>Offerings approved for Gemini</dt><dd>{intelligence.generationOffers.map(offer=>offer.name).join(', ')||'None'}</dd>
              <dt>Qualification</dt><dd>{intelligence.reasons.join(' ')||'No qualification reasons recorded.'}</dd>
              <dt>Missing information</dt><dd>{intelligence.missing.join(' ')||'None identified.'}</dd>
            </dl>
            {!intelligence.approved && <p className="card-detail">Gemini can only use approved AI sample records and segments containing those records.</p>}
            {intelligence.approved && !intelligence.permittedChannels.includes(settings.channel) && <p className="card-detail">Choose a channel with granted consent for every member.</p>}
          </section> : audience.id && !audienceError && <p role="status">Loading audience intelligence…</p>}
          <Alert text={audienceError}/>
          <section className="mt-3" aria-labelledby="generation-readiness">
            <h3 id="generation-readiness">Generation readiness</h3>
            <ul className="space-y-2 py-2 text-sm">
              {readiness.map(item=><li key={item.label}>
                <Badge tone={item.ready?'green':'neutral'}>{item.ready?(item.note?'Optional':'Ready'):'Pending'}</Badge>{' '}
                <strong>{item.label}</strong>
                {item.note && <span> · {item.note}</span>}
                {!item.ready && <p>{item.hint} {item.href && <Link className="text-link" to={item.href}>{item.link}</Link>}</p>}
              </li>)}
            </ul>
          </section>
          <button className="button primary mt-3" type="submit" disabled={Boolean(active)||!canGenerate}>
            {active==='generate' && <LoaderCircle className="motion-safe:animate-spin" size={16} aria-hidden="true"/>}
            {active==='generate'?'Generating AI Journey...':generationFailed?'Retry AI Journey':'Generate AI Journey'}
          </button>
          {active==='generate' && <p className="mt-2 text-sm"><span role="status">{progress}</span> <span>{elapsed}s elapsed</span></p>}
          {active && active!=='generate' && <p className="mt-2 text-sm" role="status">{active==='unlock'?'Checking Gemini access…':'Saving the current changes…'}</p>}
        </form>
        <Alert text={error}/>
        {status && <p role="status">{status}</p>}
      </Card>
      <Card title="Saved drafts">
        <Field label="Open a saved draft"><select className="field" value={draft?.id??''} disabled={Boolean(active)} onChange={event=>choose(event.target.value)}>
          <option value="">Select a draft</option>{drafts.map(item=><option key={item.id} value={item.id}>{item.title} · {item.audienceName??'Earlier fictional preview'}</option>)}
        </select></Field>
      </Card>
      {draft ? <Card title={title}>
        <div className="stack">
          <div><Badge tone="orange">{previous?'Previous saved draft':'Draft · review required'}</Badge>{draft.provider==='mock' && <Badge>Mock test output</Badge>}
            <h3>{draft.title}</h3><p>{draft.audienceName??draft.audienceSummary}</p><p>{draft.strategy}</p><p>Next action: {draft.nextAction}</p>
            {!!draft.insights.length && <p>Insights: {draft.insights.join(' ')}</p>}
            {!!draft.assumptions.length && <p>Assumptions: {draft.assumptions.join(' ')}</p>}
            {!!draft.missingInformation.length && <p>Missing: {draft.missingInformation.join(' ')}</p>}
            {!!draft.warnings.length && <p>Warnings: {draft.warnings.join(' ')}</p>}
            <p className="card-detail">{draft.humanReview} Send days are future recommendations. No messages were sent.</p>
          </div>
          <ol className="stack journey-timeline">
            {draft.steps.map((step,index)=><li className="card" key={step.id}>
              <h3>Step {index+1} · Day {step.day} · {step.title}</h3>
              <p>{enumLabel(step.channel)} · {step.actionObjective}</p>
              <div className="form-grid">
                <Field label="Send day"><input className="field" type="number" min={1} max={draft.configuration?.duration??30} disabled={!editAllowed||Boolean(active)} value={step.day||''} onChange={event=>changeStep(step.id,{day:event.target.valueAsNumber})}/></Field>
                {step.channel==='email' && <Field label="Subject"><input className="field" maxLength={100} disabled={!editAllowed||Boolean(active)} value={step.subject} onChange={event=>changeStep(step.id,{subject:event.target.value})}/></Field>}
              </div>
              <Field label="Message"><textarea className="field" rows={3} maxLength={step.channel==='sms'?160:600} disabled={!editAllowed||Boolean(active)} value={step.message} onChange={event=>changeStep(step.id,{message:event.target.value})}/></Field>
              {step.message.includes('{{first_name}}') && <p className="card-detail">Personalized preview: {personalize(step.message)}</p>}
              <p>Offering recommendations: {step.offeringIds.map(id=>draft.offeringLabels?.[id]??id).join(', ')||'None'}</p>
              <p>{step.reasoning}</p><p>Follow-up: {step.followUp}</p><Badge>Human review required</Badge>
              {editAllowed && <div className="mt-3">
                <button className="button" type="button" disabled={Boolean(active)||draft.steps.length<=1} onClick={()=>{setDraft({...draft,steps:draft.steps.filter(item=>item.id!==step.id)});setDirty(true);}}>Remove step</button>{' '}
                <button className="button" type="button" disabled={Boolean(active)||dirty} onClick={()=>void generate({...draft.configuration!,regenerate:{draftId:draft.id,stepId:step.id,revision:draft.revision!}})}>Regenerate step</button>
              </div>}
            </li>)}
          </ol>
          {editAllowed && <div>
            <button className="button primary" type="button" disabled={Boolean(active)||!dirty} onClick={()=>void run('save',async()=>{
              const saved=await send<JourneyDraft>('/journeys/'+draft.id,json('PUT',{revision:draft.revision,steps:draft.steps.map(({id,day,subject,message})=>({id,day,subject,message}))}));
              updateDraft(saved);setStatus('Draft edits were validated and saved.');
            })}>Save draft edits</button>{' '}
            <button className="button" type="button" disabled={Boolean(active)||dirty} onClick={()=>void generate(draft.configuration!)}>Regenerate journey</button>
            {' '}<button className="button" type="button" disabled={Boolean(active)||dirty} onClick={()=>void run('save',async()=>{
              updateDraft(await send<JourneyDraft>('/journeys/'+draft.id+'/duplicate',json('POST',{revision:draft.revision})));
              setStatus('Draft duplicated.');
            })}>Duplicate draft</button>
            {' '}<button className="button" type="button" disabled={Boolean(active)||dirty} onClick={()=>{
              if(window.confirm('Archive this journey draft?')) void run('save',async()=>{
                await send('/journeys/'+draft.id+'/archive',json('POST',{revision:draft.revision,confirm:true}));
                setDrafts(current=>current.filter(item=>item.id!==draft.id));setDraft(undefined);setStatus('Draft archived.');
              });
            }}>Archive draft</button>

          </div>}
        </div>
      </Card>:<Empty title="No journey open" detail="Generate a journey or open a saved draft to review its timeline."/>}
    </div>
  </>;
}
