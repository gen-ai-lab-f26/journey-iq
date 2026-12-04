import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import type { ApiResponse } from '../../shared/api.ts';
import { channels, consentValues } from '../../shared/customers.ts';
import { currencyDigits } from '../../shared/offerings.ts';
import { behavioralLabels, calculatedLabels, conditionFields, operatorLabels, type Condition, type ConditionField,
  type CustomerSegmentation, type CustomSegmentInput, type Operator, type SegmentDetail, type SegmentMember, type SegmentSummary,
  type SegmentationSettings } from '../../shared/segments.ts';
import type { Offering, WorkspaceView } from '../../shared/workspace.ts';
import { message } from './customer-api.ts';
import { Alert, Badge, Card, Empty, Field, Heading, Loading, Modal, Table } from './ui.tsx';

export async function segmentationApi<T>(path:string, options:RequestInit={}):Promise<T> {
  const response=await fetch('/api/'+path,{...options,headers:options.body?{'Content-Type':'application/json'}:undefined});
  const result=await response.json() as ApiResponse<T>;
  if(!result.ok) throw new Error(result.error.message);
  if(!response.ok) throw new Error('Could not load segmentation data.');
  return result.data;
}

type SegmentList = {asOf:string;currency:string;segments:SegmentSummary[]};
type Preview = {asOf:string;count:number;members:SegmentMember[]};
const initialCondition:Condition = {field:'type',operator:'eq',value:'individual'};
const display=(value:string)=>value.replace(/^./,char=>char.toUpperCase());

function MemberTable({ members }: { members:SegmentMember[] }) {
  if(!members.length) return <Empty title="No matching customers" detail="Membership updates as recorded customer data changes." />;
  return <Table label="Segment members" columns={['Customer','Type','Lifecycle','Qualification','Consent by channel']} rows={members.map(item=>({
    id:item.id,cells:[
      <><Link className="text-link" to={'/customers/'+encodeURIComponent(item.id)}>{item.name}</Link><small>{item.company || item.reference}</small></>,
      display(item.type),<Badge>{calculatedLabels[item.stage]}</Badge>,
      <ul>{item.reasons.map((reason,index)=><li key={index}>{reason}</li>)}</ul>,
      <span className="text-xs">{channels.map(channel=>`${channel}: ${item.consent[channel]}`).join(' · ')}</span>,
    ],
  }))}/>;
}

const optionsByField:Partial<Record<ConditionField,readonly (readonly [string,string])[]>> = {
  type:[['individual','Individual'],['business','Business']], lifecycle:Object.entries(calculatedLabels),
  channel:channels.map(channel=>[channel,display(channel)]),
  subscription:[['yes','Yes'],['no','No']],
  ...Object.fromEntries(channels.map(channel=>[channel,consentValues.map(status=>[status,display(status)])])),
};

function RuleEditor({ initial, currency, close, saved }: {
  initial?:SegmentSummary;currency:string;close:()=>void;saved:(id:string)=>void;
}) {
  const [form,setForm]=useState<CustomSegmentInput>(()=>({
    name:initial?.name??'',description:initial?.description??'',
    definition:initial?.definition??{mode:'and',conditions:[initialCondition]},
  }));
  const [preview,setPreview]=useState<Preview|null>(null);
  const [offerings,setOfferings]=useState<Offering[]>([]);
  const [previewError,setPreviewError]=useState('');
  const [error,setError]=useState('');
  const [saving,setSaving]=useState(false);
  const [pending,setPending]=useState(true);
  const serialized=JSON.stringify({definition:form.definition});
  useEffect(()=>{
    const controller=new AbortController();
    void segmentationApi<WorkspaceView>('workspace/offerings',{signal:controller.signal}).then(data=>setOfferings(data.offerings)).catch(()=>{});
    return ()=>controller.abort();
  },[]);
  useEffect(()=>{
    const controller=new AbortController();
    setPending(true);setPreview(null);setPreviewError('');
    const timer=setTimeout(()=>{
      void segmentationApi<Preview>('segments/preview',{method:'POST',body:serialized,signal:controller.signal})
        .then(result=>{if(!controller.signal.aborted)setPreview(result);})
        .catch(failure=>{if(!controller.signal.aborted)setPreviewError(message(failure));})
        .finally(()=>{if(!controller.signal.aborted)setPending(false);});
    },220);
    return ()=>{clearTimeout(timer);controller.abort();};
  },[serialized]);
  function update(index:number, changes:Partial<Condition>) {
    setForm(old=>({...old,definition:{...old.definition,conditions:old.definition.conditions.map((condition,i)=>i===index?{...condition,...changes}:condition)}}));
  }
  async function submit(event:FormEvent) {
    event.preventDefault();setSaving(true);setError('');
    try {
      const result=await segmentationApi<{id:string}>(initial?'segments/'+encodeURIComponent(initial.id):'segments',{
        method:initial?'PUT':'POST',body:JSON.stringify({...form,revision:initial?.revision}),
      });
      saved(result.id);
    } catch(failure){setError(message(failure));}
    finally{setSaving(false);}
  }
  return <Modal title={initial?'Edit segment':'Create segment'} close={saving?()=>{}:close}>
    <form className="crm-form" onSubmit={submit}>
      <Field label="Segment name"><input className="field" value={form.name} maxLength={100} required onChange={event=>setForm(old=>({...old,name:event.target.value}))}/></Field>
      <Field label="Description"><textarea className="field" value={form.description} maxLength={1000} onChange={event=>setForm(old=>({...old,description:event.target.value}))}/></Field>
      <Field label="Match logic"><select className="field" value={form.definition.mode} onChange={event=>setForm(old=>({...old,definition:{...old.definition,mode:event.target.value==='or'?'or':'and'}}))}>
        <option value="and">All conditions (AND)</option><option value="or">Any condition (OR)</option>
      </select></Field>
      {form.definition.conditions.map((condition,index)=>{
        const kind=conditionFields[condition.field][1];
        const fieldOptions=condition.field==='offering'?offerings.map(offer=>[offer.id,offer.name] as const):optionsByField[condition.field];
        const allowed:Operator[]=['eq','ne','unknown',...(kind==='number'?['gt','lt','between'] as const:kind==='text'?['contains'] as const:[])];
        return <fieldset className="card crm-rule" key={index}>
          <legend>Condition {index+1}</legend>
          <div className="form-grid">
            <Field label="Attribute"><select className="field" value={condition.field} onChange={event=>{
              const field=event.target.value as ConditionField;
              update(index,{field,operator:'eq',value:undefined,end:undefined});
            }}>{Object.entries(conditionFields).map(([key,[label]])=><option key={key} value={key}>{label}</option>)}</select></Field>
            <Field label="Operator"><select className="field" value={condition.operator} onChange={event=>update(index,{operator:event.target.value as Operator,end:undefined})}>
              {allowed.map(key=><option value={key} key={key}>{operatorLabels[key]}</option>)}</select></Field>
            {condition.operator!=='unknown' && <Field label="Value">{fieldOptions
              ? <select className="field" value={condition.value??''} onChange={event=>update(index,{value:event.target.value})}>
                <option value="">Choose a value</option>{fieldOptions.map(([value,name])=><option key={value} value={value}>{name}</option>)}</select>
              : <input className="field" type={kind==='number'?'number':'text'} min={kind==='number'?0:undefined}
                value={condition.value??''} onChange={event=>update(index,{value:kind==='number'?(event.target.value===''?undefined:Number(event.target.value)):event.target.value})}/>}</Field>}
            {condition.operator==='between' && <Field label="Upper bound"><input className="field" type="number" min={0} value={condition.end??''}
              onChange={event=>update(index,{end:event.target.value===''?undefined:Number(event.target.value)})}/></Field>}
          </div>
          {condition.field==='spending' && <p className="card-detail">Amounts use {currency} minor units. One major unit equals {10**currencyDigits(currency)} minor units.</p>}
          {form.definition.conditions.length>1 && <button type="button" className="button mt-3" onClick={()=>setForm(old=>({...old,definition:{...old.definition,conditions:old.definition.conditions.filter((_,i)=>i!==index)}}))}>Remove condition {index+1}</button>}
        </fieldset>;
      })}
      <button type="button" className="button" disabled={form.definition.conditions.length>=12} onClick={()=>setForm(old=>({...old,definition:{...old.definition,conditions:[...old.definition.conditions,initialCondition]}}))}>Add condition</button>
      <section aria-label="Live preview" aria-live="polite">
        <h2>Live preview</h2>
        {pending ? <p>Calculating membership…</p> : preview ? <><p>{preview.count} matching customers</p>{preview.members.length>0&&<MemberTable members={preview.members}/>}</> : <p className="card-detail">{previewError}</p>}
      </section>
      <Alert text={error}/><button className="button primary" disabled={saving||pending||!preview}>Save segment</button>
    </form>
  </Modal>;
}

export function Segments() {
  const [data,setData]=useState<SegmentList|null>(null);
  const [error,setError]=useState('');
  const [search,setSearch]=useState('');
  const [kind,setKind]=useState('');
  const {state}=useLocation();
  const [editing,setEditing]=useState(state?.action==='add');
  const navigate=useNavigate();
  useEffect(()=>{
    const controller=new AbortController();
    void segmentationApi<SegmentList>('segments',{signal:controller.signal}).then(setData).catch(failure=>{if(!controller.signal.aborted)setError(message(failure));});
    return ()=>controller.abort();
  },[]);
  const filtered=data?.segments.filter(segment=>(!kind||segment.kind===kind)&&
    [segment.name,segment.description].some(text=>text.toLowerCase().includes(search.trim().toLowerCase())))??[];
  const lifecycle=data?.segments.filter(item=>item.kind==='lifecycle')??[];
  const total=lifecycle.reduce((sum,item)=>sum+item.count,0);
  return <>
    <Heading title="Segments" detail="Review calculated lifecycle stages and overlapping customer groups." actions={<button className="button primary" onClick={()=>setEditing(true)}>Create segment</button>}/>
    <Alert text={error}/>{!data&&!error&&<Loading/>}
    {data&&<>
      <Card title="Lifecycle distribution" detail={`${total} customers · evaluated ${data.asOf}`}>
        <ul className="distribution">{lifecycle.map(segment=><li key={segment.id}>
          <Link className="text-link" to={'/segments/'+segment.id}>{segment.name}</Link>
          <progress max={Math.max(total,1)} value={segment.count} aria-label={segment.name}/><strong>{segment.count}</strong>
        </li>)}</ul>
      </Card>
      <Card title="Segment overview" detail="Each customer has one lifecycle stage and may match multiple behavioral and custom segments.">
        <div className="toolbar">
          <Field label="Search segments"><input className="field" type="search" value={search} onChange={event=>setSearch(event.target.value)}/></Field>
          <Field label="Segment type"><select className="field" value={kind} onChange={event=>setKind(event.target.value)}>
            <option value="">All types</option><option value="lifecycle">Lifecycle</option><option value="behavioral">Behavioral</option><option value="custom">Custom</option>
          </select></Field>
        </div>
        {filtered.length?<Table label="Segments" columns={['Segment','Type','Qualification criteria','Customers','Suggested objective']}
          rows={filtered.map(item=>({id:item.id,cells:[
            <><Link className="text-link" to={'/segments/'+encodeURIComponent(item.id)}>{item.name}</Link><small>{item.description}</small></>,
            <Badge>{item.kind}</Badge>,item.criteria.join(' · '),item.count,item.objectives.join(', ')||'—',
          ]}))}/>:<Empty title="No matching segments" detail="Change your search or create a custom segment."/>}
      </Card>
    </>}
    {editing&&<RuleEditor currency={data?.currency??'USD'} close={()=>setEditing(false)} saved={id=>navigate('/segments/'+encodeURIComponent(id))}/>}
  </>;
}

export function SegmentProfile() {
  const {segmentId=''}=useParams();
  const route='segments/'+encodeURIComponent(segmentId);
  const navigate=useNavigate();
  const [data,setData]=useState<SegmentDetail|null>(null);
  const [settings,setSettings]=useState<SegmentationSettings|null>(null);
  const [error,setError]=useState('');
  const [editor,setEditor]=useState<'edit'|'delete'|null>(null);
  const [revision,setRevision]=useState(0);
  const [busy,setBusy]=useState(false);
  const [page,setPage]=useState(0);
  useEffect(()=>{
    const controller=new AbortController();
    void segmentationApi<SegmentDetail>(route,{signal:controller.signal}).then(setData).catch(failure=>{if(!controller.signal.aborted)setError(message(failure));});
    void segmentationApi<SegmentationSettings>('segmentation-settings',{signal:controller.signal}).then(setSettings).catch(()=>{});
    return ()=>controller.abort();
  },[route,revision]);
  async function action(command:'duplicate'|'delete') {
    setBusy(true);setError('');
    try {
      const result=await segmentationApi<{id:string}>(route+'/'+command,{method:'POST',body:JSON.stringify({confirm:true,revision:data?.segment.revision})});
      navigate(command==='duplicate'?'/segments/'+encodeURIComponent(result.id):'/segments');
    } catch(failure){setError(message(failure));}
    finally{setBusy(false);}
  }
  const item=data?.segment;
  if(!item||!data) return <><Link to="/segments" className="text-link">Back to segments</Link>{error?<Alert text={error}/>:<Loading/>}</>;
  return <>
    <Link to="/segments" className="text-link back-link">Back to segments</Link>
    <Heading title={item.name} detail={item.description} actions={<div className="actions">
      <a className="button" href={'/api/'+route+'/export'}>Export member CSV</a>
      <Link className="button" to={'/journeys?segment='+encodeURIComponent(item.id)}>Select for journey</Link>
      {item.kind==='custom'&&<>
        <button className="button" onClick={()=>setEditor('edit')}>Edit segment</button>
        <button className="button" disabled={busy} onClick={()=>void action('duplicate')}>Duplicate segment</button>
        <button className="button" onClick={()=>setEditor('delete')}>Delete segment</button>
      </>}
    </div>}/>
    <Alert text={error}/>
    <Card title="Qualification rules" detail={`${item.count} customers · evaluated ${data.asOf}`}>
      <ul className="simple-list">{item.criteria.map((rule,index)=><li key={index}>{rule}</li>)}</ul>
      {item.objectives.length>0&&<p className="card-detail">Suggested campaign objectives: {item.objectives.join(', ')}.</p>}
    </Card>
    <Card title="Customer membership" detail="Consent reflects recorded status for each channel.">
      <MemberTable members={data.members.slice(page*25,(page+1)*25)}/>
      {data.members.length>25&&<div className="actions">
        <button className="button" disabled={page===0} onClick={()=>setPage(page-1)}>Previous</button>
        <span>Page {page+1} of {Math.ceil(data.members.length/25)}</span>
        <button className="button" disabled={(page+1)*25>=data.members.length} onClick={()=>setPage(page+1)}>Next</button>
      </div>}
    </Card>
    {editor==='edit'&&<RuleEditor initial={item} currency={settings?.currency??'USD'} close={()=>setEditor(null)} saved={()=>{setEditor(null);setPage(0);setRevision(value=>value+1);}}/>}
    {editor==='delete'&&<Modal title="Delete segment?" close={busy?()=>{}:()=>setEditor(null)}><div className="crm-form">
      <p>Delete {item.name} from the Segments directory? Customer records and prior journey links are preserved.</p>
      <Alert text={error}/><button className="button primary" disabled={busy} onClick={()=>void action('delete')}>Confirm deletion</button>
    </div></Modal>}
  </>;
}

const ruleLabels: Record<keyof SegmentationSettings['rules'],string> = {
  newDays:'New customer window in days',activeDays:'Active customer window in days',riskDays:'At-risk threshold in days',
  inactiveDays:'Inactive threshold in days',loyaltyPurchases:'Minimum purchases for loyalty',highValueMinor:'High-value threshold (minor units)',
  frequencyDays:'Purchase frequency window in days',frequencyPurchases:'Minimum purchases in frequency window',
  engagementDays:'Engagement window in days',engagementCount:'Minimum recorded interactions',
};

export function SegmentationSettingsForm({refresh}:{refresh:()=>void}) {
  const [settings,setSettings]=useState<SegmentationSettings|null>(null);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [saving,setSaving]=useState(false);
  useEffect(()=>{
    const controller=new AbortController();
    void segmentationApi<SegmentationSettings>('segmentation-settings',{signal:controller.signal}).then(setSettings).catch(failure=>{if(!controller.signal.aborted)setError(message(failure));});
    return ()=>controller.abort();
  },[]);
  async function save(event:FormEvent) {
    event.preventDefault();setError('');setNotice('');setSaving(true);
    try{
      const saved=await segmentationApi<SegmentationSettings>('segmentation-settings',{method:'PUT',body:JSON.stringify(settings)});
      setSettings(saved);setNotice('Segmentation rules saved.');refresh();
    }catch(failure){setError(message(failure));}
    finally{setSaving(false);}
  }
  return <Card title="Segmentation rules" detail="Defaults are adjustable. Use new days ≤ active days < at-risk days < inactive days.">
    <Alert text={error}/>{notice&&<p role="status">{notice}</p>}
    {!settings&&!error&&<Loading/>}
    {settings&&<form className="crm-form" onSubmit={save}>
      <div className="form-grid">
        <Field label="Workspace currency"><input className="field" required maxLength={3} value={settings.currency} onChange={event=>setSettings({...settings,currency:event.target.value})}/></Field>
        {(Object.keys(ruleLabels) as (keyof typeof ruleLabels)[]).map(key=><Field key={key} label={ruleLabels[key]}>
          <input className="field" type="number" required min={1} value={Number.isFinite(settings.rules[key])?settings.rules[key]:''} onChange={event=>setSettings({
            ...settings,rules:{...settings.rules,[key]:event.target.valueAsNumber},
          })}/>
        </Field>)}
      </div>
      <p className="card-detail">All spending thresholds use minor units in the workspace currency. Activity is based on recorded data.</p>
      <button className="button primary" disabled={saving}>Save segmentation rules</button>
    </form>}
  </Card>;
}

export function ProfileSegmentation({ customerId, revision }: {customerId:string;revision:number}) {
  const [data,setData]=useState<CustomerSegmentation|null>(null);
  const [error,setError]=useState('');
  useEffect(()=>{
    const controller=new AbortController();
    void segmentationApi<CustomerSegmentation>('customer-segments/'+encodeURIComponent(customerId),{signal:controller.signal})
      .then(result=>{setData(result);setError('');}).catch(failure=>{if(!controller.signal.aborted)setError(message(failure));});
    return ()=>controller.abort();
  },[customerId,revision]);
  return <Card title="Calculated segmentation" detail={data?`Rule-based evaluation · ${data.asOf}`:undefined}>
    <Alert text={error}/>{!data&&!error&&<Loading/>}
    {data&&<>
      <div className="actions"><Link className="text-link" to={'/segments/lifecycle-'+data.stage}>{calculatedLabels[data.stage]}</Link></div>
      <p className="card-detail">{data.reasons.join(' ')}</p>
      {(data.behaviors.length>0||data.custom.length>0)&&<ul className="simple-list">
        {data.behaviors.map(item=><li key={item.key}><Link className="text-link" to={'/segments/behavior-'+item.key}>{behavioralLabels[item.key]}</Link><span>{item.reason}</span></li>)}
        {data.custom.map(item=><li key={item.id}><Link className="text-link" to={'/segments/'+item.id}>{item.name}</Link><span>{item.reasons.join(' · ')}</span></li>)}
      </ul>}
      {data.opportunities.map(text=><p className="card-detail" key={text}>{text} Check consent before outreach.</p>)}
    </>}
  </Card>;
}
