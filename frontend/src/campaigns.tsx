import { useEffect, useState } from 'react';
import type { ApiResponse } from '../../shared/api.ts';
import { campaignStatuses, reviewChecks, type Campaign } from '../../shared/campaigns.ts';
import type { WorkspacePreferences } from '../../shared/workspace.ts';
import type { JourneyDraft } from '../../shared/journeys.ts';
import { Alert, Badge, Card, Empty, Field, Heading, Table } from './ui.tsx';

type Summary={id:string;name:string;status:Campaign['status']};
const label=(value:string)=>value.replaceAll('_',' ');
async function read<T>(path:string,method='GET',body?:unknown) {
  const result=await fetch('/api'+path,{method,headers:body?{'Content-Type':'application/json'}:undefined,
    body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(20000)});
  if(!result.headers.get('content-type')?.includes('json')) throw new Error('JourneyIQ did not receive a complete server response. Try reopening the current site.');
  const payload:ApiResponse<T>=await result.json();
  if(!payload.ok) throw new Error(payload.error.message);
  return payload.data;
}

export function Campaigns() {
  const [register,setRegister]=useState<Summary[]>([]);
  const [drafts,setDrafts]=useState<JourneyDraft[]>([]);
  const [source,setSource]=useState('');
  const [title,setTitle]=useState('');
  const [selected,setSelected]=useState<Campaign>();
  const [filter,setFilter]=useState('');
  const [search,setSearch]=useState('');
  const [reviewer,setReviewer]=useState('');
  const [checks,setChecks]=useState<string[]>([]);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [status,setStatus]=useState('');
  const [dirty,setDirty]=useState(false);
  const [ready,setReady]=useState(false);
  const [preferred,setPreferred]=useState<'csv'|'json'>('csv');
  const list=async()=>setRegister(await read<Summary[]>('/campaigns'));
  const refresh=(campaign:Campaign)=>{setSelected(campaign);setDirty(false);setChecks([]);};
  const run=async (work:()=>Promise<void>)=>{
    if(busy)return;
    setBusy(true);setError('');setStatus('');
    try{await work();}catch(problem){setError(problem instanceof Error?problem.message:'The campaign request failed.');}
    finally{setBusy(false);}
  };
  useEffect(()=>{
    void Promise.all([list(),read<WorkspacePreferences>('/workspace-preferences').then(item=>setPreferred(item.exportFormat)),read<JourneyDraft[]>('/ai/journeys').then(items=>setDrafts(items.filter(item=>item.configuration?.audience)))])
      .then(()=>setReady(true)).catch(problem=>setError(problem.message));
  },[]);
  const visible=register.filter(row=>row.name.toLowerCase().includes(search.trim().toLowerCase())&&(!filter||filter===row.status));
  const action=(name:string,body:Record<string,unknown>={})=>void run(async()=>{
    if(!selected)return;
    const result=await read<Campaign|{deleted:true}>('/campaigns/'+selected.id+'/'+name,'POST',{...body,revision:selected.revision});
    if('deleted' in result){setSelected(undefined);setStatus('Campaign removed.');} else {refresh(result);setStatus('Campaign updated.');}
    await list();
  });
  const download=(format:'csv'|'json')=>void run(async()=>{
    if(!selected)return;
    const response=await fetch('/api/campaigns/'+selected.id+'/export',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({revision:selected.revision,format}),signal:AbortSignal.timeout(20000)});
    if(!response.ok){const failure:ApiResponse<never>=await response.json();throw new Error(failure.ok?'Export failed.':failure.error.message);}
    const href=URL.createObjectURL(await response.blob());
    const link=document.createElement('a');link.href=href;link.download='campaign-plan.'+format;link.click();setTimeout(()=>URL.revokeObjectURL(href),1000);
    refresh(await read<Campaign>('/campaigns/'+selected.id));await list();setStatus('Campaign plan downloaded for manual handoff.');
  });
  const confirmation=(verb:'archive'|'delete')=>{if(window.confirm(`${verb==='archive'?'Archive':'Delete'} this campaign?`))action(verb,{confirm:true});};
  const updateStep=(id:string,edit:Partial<{day:number;subject:string;message:string}>)=>{
    setSelected(current=>current&&({...current,plan:{...current.plan,steps:current.plan.steps.map(step=>step.id===id?{...step,...edit}:step)}}));
    setDirty(true);
  };
  return <><Heading title="Campaigns" detail="Review drafts, approve a revision, and export plans for manual handoff."/><div className="stack">
    <Card title="Create from a saved journey">
      <form onSubmit={event=>{event.preventDefault();void run(async()=>{
        refresh(await read<Campaign>('/campaigns','POST',{draftId:source,name:title}));setTitle('');setSource('');await list();
        setStatus('Campaign draft created.');
      });}}>
        <div className="form-grid">
          <Field label="Saved journey"><select className="field" required value={source} onChange={event=>setSource(event.target.value)}><option value="">Choose a journey</option>{drafts.map(item=><option key={item.id} value={item.id}>{item.title} · {item.audienceName}</option>)}</select></Field>
          <Field label="Campaign name"><input className="field" required maxLength={120} value={title} onChange={event=>setTitle(event.target.value)}/></Field>
        </div>
        <button className="button primary mt-3" disabled={busy||!drafts.length}>Create campaign</button>
        <p className="card-detail">Remote teammates can unlock campaign controls in the AI Journey Builder.</p>
      </form>
    </Card>
    <Alert text={error}/>{status&&<p role="status">{status}</p>}{!ready&&!error&&<p role="status">Loading campaigns…</p>}
    <Card title="Campaign register">
      <div className="form-grid">
        <Field label="Search campaigns"><input className="field" value={search} onChange={event=>setSearch(event.target.value)}/></Field>
        <Field label="Status"><select className="field" value={filter} onChange={event=>setFilter(event.target.value)}><option value="">All statuses</option>{campaignStatuses.map(value=><option key={value} value={value}>{label(value)}</option>)}</select></Field>
      </div>
      {visible.length?<Table label="Campaigns" columns={['Campaign','Status']} rows={visible.map(row=>({id:row.id,cells:[
        <button className="text-link" disabled={busy} onClick={()=>void run(async()=>refresh(await read<Campaign>('/campaigns/'+row.id)))}>{row.name}</button>,
        <Badge tone={row.status==='approved'||row.status==='exported'?'green':'neutral'}>{label(row.status)}</Badge>,
      ]}))}/>:ready&&<Empty title="No matching campaigns" detail="Create a campaign from a saved journey or change your filters."/>}
    </Card>
    {selected&&<Card title="Campaign review">
      <div className="stack">
        <div><Badge>{label(selected.status)} · Revision {selected.revision}</Badge>
          <p><strong>{selected.plan.audienceName??selected.plan.audienceSummary}</strong> · {label(selected.plan.objective)}</p>
          <p>{selected.plan.strategy}</p><p>Next action: {selected.plan.nextAction}</p>
          {!!selected.plan.insights.length&&<p>Insights: {selected.plan.insights.join(' ')}</p>}
          {!!selected.plan.assumptions.length&&<p>Assumptions: {selected.plan.assumptions.join(' ')}</p>}
          {!!selected.plan.warnings.length&&<p>Warnings: {selected.plan.warnings.join(' ')}</p>}
          {!!selected.plan.missingInformation.length&&<p>Missing information: {selected.plan.missingInformation.join(' ')}</p>}
          <p>{selected.validation.message}</p>
          {selected.approvedAt&&<p>Approved by {selected.approvedBy} on {selected.approvedAt} UTC.</p>}
          {selected.exportedAt&&<p>Plan exported on {selected.exportedAt} UTC.</p>}
        </div>
        <Field label="Campaign name"><input className="field" maxLength={120} value={selected.name} disabled={busy||selected.status==='archived'}
          onChange={event=>{setSelected({...selected,name:event.target.value});setDirty(true);}}/></Field>
        {selected.plan.steps.map((step,index)=><section className="card" key={step.id}>
          <h3>Step {index+1} · {step.channel.toUpperCase()}</h3><p>{step.actionObjective}</p>
          <div className="form-grid">
            <Field label="Recommended send day"><input className="field" type="number" min={1} max={selected.plan.configuration?.duration} value={step.day||''} disabled={busy||selected.status==='archived'} onChange={event=>updateStep(step.id,{day:event.target.valueAsNumber})}/></Field>
            {step.channel==='email'&&<Field label="Subject"><input className="field" maxLength={100} value={step.subject} disabled={busy||selected.status==='archived'} onChange={event=>updateStep(step.id,{subject:event.target.value})}/></Field>}
          </div>
          <Field label="Message"><textarea className="field" rows={3} value={step.message} maxLength={step.channel==='sms'?160:600} disabled={busy||selected.status==='archived'} onChange={event=>updateStep(step.id,{message:event.target.value})}/></Field>
          <p>Offerings: {step.offeringIds.map(id=>selected.plan.offeringLabels?.[id]??id).join(', ')||'None'}</p>
          <p>{step.reasoning}</p><p>Follow-up: {step.followUp}</p>
        </section>)}
        <div className="actions">
          <button className="button primary" disabled={busy||!dirty||selected.status==='archived'} onClick={()=>void run(async()=>{
            refresh(await read<Campaign>('/campaigns/'+selected.id,'PUT',{revision:selected.revision,name:selected.name,steps:selected.plan.steps.map(({id,day,subject,message})=>({id,day,subject,message}))}));await list();setStatus('New draft revision saved. Review and approve it before export.');
          })}>Save new revision</button>
          <button className="button" disabled={busy||dirty||!['draft','in_review'].includes(selected.status)} onClick={()=>action('review')}>{selected.status==='in_review'?'Refresh review':'Submit for review'}</button>
          <button className="button" disabled={busy||dirty} onClick={()=>action('duplicate',{name:selected.name.slice(0,112)+' (copy)'})}>Duplicate</button>
          <button className="button" disabled={busy||selected.status==='archived'} onClick={()=>confirmation('archive')}>Archive</button>
          <button className="button" disabled={busy} onClick={()=>confirmation('delete')}>Delete</button>
        </div>
        {selected.status==='in_review'&&<fieldset className="stack"><legend>Human review</legend>
          {reviewChecks.map(check=><label key={check}><input type="checkbox" checked={checks.includes(check)} onChange={event=>setChecks(event.target.checked?[...checks,check]:checks.filter(item=>item!==check))}/> {check}</label>)}
          <Field label="Reviewer name (for localhost review)"><input className="field" value={reviewer} maxLength={120} onChange={event=>setReviewer(event.target.value)}/></Field>
          <button className="button primary" disabled={busy||dirty||!selected.validation.ok||checks.length!==reviewChecks.length} onClick={()=>action('approve',{checks,reviewer})}>Approve revision</button>
        </fieldset>}
        {['approved','exported'].includes(selected.status)&&<div className="actions">
          <button className="button" disabled={busy||dirty||!selected.validation.ok} onClick={()=>download(preferred)}>Export {preferred.toUpperCase()}</button>
          <button className="button" disabled={busy||dirty||!selected.validation.ok} onClick={()=>download(preferred==='csv'?'json':'csv')}>Export {preferred==='csv'?'JSON':'CSV'}</button>
        </div>}
      </div>
    </Card>}
  </div></>;
}
