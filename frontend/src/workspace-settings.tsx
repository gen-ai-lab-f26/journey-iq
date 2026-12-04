import { useEffect,useState } from 'react';
import type { ApiResponse } from '../../shared/api.ts';
import type { WorkspacePreferences } from '../../shared/workspace.ts';
import { journeyTones } from '../../shared/journeys.ts';
import { SegmentationSettingsForm } from './segments.tsx';
import { Alert,Card,Field,Heading,Loading } from './ui.tsx';

export function Settings({refresh}:{refresh:()=>void}){
  const [form,setForm]=useState<WorkspacePreferences>();
  const [error,setError]=useState('');
  const [status,setStatus]=useState('');
  const [busy,setBusy]=useState(false);
  const [revision,setRevision]=useState(0);
  const [retry,setRetry]=useState(0);
  useEffect(()=>{
    const controller=new AbortController();
    void fetch('/api/workspace-preferences',{signal:controller.signal})
      .then(response=>response.json() as Promise<ApiResponse<WorkspacePreferences>>)
      .then(data=>{if(data.ok)setForm(data.data);else setError(data.error.message);})
      .catch(()=>{if(!controller.signal.aborted)setError('Workspace preferences could not be loaded.');});
    return ()=>controller.abort();
  },[retry]);
  function change<K extends keyof WorkspacePreferences>(key:K,value:WorkspacePreferences[K]){
    setForm(current=>current&&({...current,[key]:value}));
  }
  return <><Heading title="Settings" detail="Manage business, journey, and segmentation preferences."/><div className="stack">
    <Card title="Workspace preferences" detail="Remote changes require the same team code used to unlock Gemini.">
      <Alert text={error}/>{status&&<p role="status">{status}</p>}
      {!form&&(!error?<Loading/>:<button className="button" onClick={()=>setRetry(value=>value+1)}>Retry</button>)}
      {form&&<form onSubmit={async event=>{
        event.preventDefault();if(busy)return;setBusy(true);setError('');setStatus('');
        try{
          const response=await fetch('/api/workspace-preferences',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(form)});
          const data:ApiResponse<WorkspacePreferences>=await response.json();
          if(!data.ok){setError(data.error.message);return;}
          setForm(data.data);setStatus('Workspace preferences saved.');setRevision(value=>value+1);refresh();
        }catch{setError('Workspace preferences could not be saved.');}
        finally{setBusy(false);}
      }}>
        <div className="form-grid">
          {([['name','Business name'],['industry','Industry'],['businessType','Business type'],['currency','Currency code'],['timezone','Timezone']] as const).map(([key,label])=>
            <Field key={key} label={label}><input className="field" required={key==='name'||key==='currency'||key==='timezone'} value={form[key]} maxLength={key==='currency'?3:100} onChange={event=>change(key,event.target.value)}/></Field>)}
          <Field label="Brand tone"><select className="field" value={form.tone} onChange={event=>change('tone',event.target.value as WorkspacePreferences['tone'])}>{journeyTones.map(tone=><option key={tone}>{tone}</option>)}</select></Field>
          <Field label="Default journey duration"><input className="field" type="number" required min={7} max={30} value={form.defaultDuration||''} onChange={event=>change('defaultDuration',event.target.valueAsNumber)}/></Field>
          <Field label="Minimum days between messages"><input className="field" type="number" required min={3} max={29} value={form.minimumGap||''} onChange={event=>change('minimumGap',event.target.valueAsNumber)}/></Field>
          <Field label="Preferred campaign export"><select className="field" value={form.exportFormat} onChange={event=>change('exportFormat',event.target.value as 'csv'|'json')}><option value="csv">CSV</option><option value="json">JSON</option></select></Field>
        </div>
        <Field label="Business description"><textarea className="field" maxLength={1000} rows={3} value={form.description} onChange={event=>change('description',event.target.value)}/></Field>
        <fieldset className="mt-3"><legend>Permitted journey channels</legend>
          {(['email','sms'] as const).map(channel=><label key={channel} className="mr-3"><input type="checkbox" checked={form.channels.includes(channel)} onChange={event=>change('channels',event.target.checked?[...form.channels,channel]:form.channels.filter(item=>item!==channel))}/> {channel.toUpperCase()}</label>)}
        </fieldset>
        <button className="button primary mt-3" disabled={busy}>{busy?'Saving…':'Save workspace preferences'}</button>
      </form>}
    </Card>
    <SegmentationSettingsForm key={revision} refresh={()=>{setRetry(value=>value+1);refresh();}}/>
  </div></>;
}
