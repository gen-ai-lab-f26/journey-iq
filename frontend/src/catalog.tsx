import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useParams, useSearchParams } from 'react-router';
import { billingFrequencies, catalogFields, offeringKinds, offeringStatuses, type CatalogDetail, type CatalogField, type CatalogInput, type CatalogList, type CatalogRecord } from '../../shared/offerings.ts';
import { crmApi, message } from './customer-api.ts';
import { CsvImporter } from './csv-importer.tsx';
import { Alert, Badge, Card, Empty, Field, Heading, Loading, Modal, Table, money } from './ui.tsx';

const labels: Record<CatalogField, string> = {
  code: 'SKU or external reference', name: 'Offering name', kind: 'Offering type', category: 'Category',
  description: 'Description', price: 'Price', currency: 'Currency', billing: 'Billing frequency',
  status: 'Availability', inventory: 'Inventory quantity', audience: 'Target audience', targetType: 'Customer type',
  tags: 'Tags', repeat: 'Repeat purchases', interval: 'Repurchase interval in days', complementary: 'Complementary references',
  upgrades: 'Upgrade references', ai: 'AI recommendation eligibility',
};
const kindLabels: Record<string, string> = { physical: 'Physical product', digital: 'Digital product', service: 'Service', subscription: 'Subscription' };
const optionLabel = (value: string) => kindLabels[value] ?? value.replaceAll('-', ' ').replace(/^./, char => char.toUpperCase());
const emptyInput = Object.fromEntries(catalogFields.map(field => [field, ''])) as CatalogInput;
const api = <T,>(path: string, method = 'GET', body?: unknown, signal?: AbortSignal) => crmApi<T>('offerings', path, method, body, signal);

function Filter({ label, value, options, change }: { label: string; value: string; options: readonly (readonly [string,string])[]; change: (value: string) => void }) {
  return <Field label={label}><select className="field" value={value} onChange={event => change(event.target.value)}>
    {options.map(([key,title]) => <option key={key} value={key}>{title}</option>)}
  </select></Field>;
}
const choices = (values: readonly string[]) => values.map(value => [value, optionLabel(value)] as const);

function OfferingForm({ item, close, saved }: { item?: CatalogRecord; close: () => void; saved: () => void }) {
  const [data, setData] = useState<CatalogInput>(() => item ?? { ...emptyInput, kind:'physical',currency:'USD',status:'available',repeat:'no',ai:'yes' });
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const change = (key: CatalogField) => (value: string) => setData(previous => ({ ...previous, [key]:value,
    ...(key==='kind' && value!=='physical' ? {inventory:''} : {}),
    ...(key==='kind' && value!=='subscription' ? {billing:''} : {}),
    ...(key==='repeat' && value==='no' ? {interval:''} : {}),
  }));
  const text = (key: CatalogField, props: { required?: boolean; inputMode?: 'numeric'|'decimal'; maxLength?: number } = {}) =>
    <Field label={labels[key]}><input className="field" value={data[key]} onChange={event => change(key)(event.target.value)} {...props} /></Field>;
  async function submit(event: FormEvent) {
    event.preventDefault(); setError(''); setBusy(true);
    try { await api(item ? '/' + encodeURIComponent(item.id) : '', item ? 'PUT' : 'POST', { ...data, revision: item?.revision }); saved(); }
    catch (failure) { setError(message(failure)); }
    finally { setBusy(false); }
  }
  return <Modal title={item ? 'Edit offering' : 'Add offering'} close={busy ? () => {} : close}>
    <form className="crm-form" onSubmit={submit}>
      <div className="form-grid">
        {text('name',{required:true})}{text('code')}
        <Filter label={labels.kind} value={data.kind} options={choices(offeringKinds)} change={change('kind')} />
        {text('category')}{text('price',{inputMode:'decimal'})}{text('currency',{maxLength:3})}
        {data.kind==='subscription' && <Filter label={labels.billing} value={data.billing} options={[[ '', 'Unspecified'],...choices(billingFrequencies)]} change={change('billing')} />}
        <Filter label={labels.status} value={data.status} options={choices(item ? offeringStatuses : offeringStatuses.slice(0,3))} change={change('status')} />
        {data.kind==='physical' && text('inventory',{inputMode:'numeric'})}
        <Filter label={labels.targetType} value={data.targetType} options={[[ '', 'Any customer'],...choices(['individual','business'])]} change={change('targetType')} />
        {text('audience')}{text('tags')}
        <Filter label={labels.repeat} value={data.repeat} options={choices(['yes','no'])} change={change('repeat')} />
        {data.repeat==='yes' && text('interval',{inputMode:'numeric'})}
        <Filter label={labels.ai} value={data.ai} options={choices(['yes','no'])} change={change('ai')} />
        {text('complementary')}{text('upgrades')}
      </div>
      <Field label={labels.description}><textarea className="field" value={data.description} onChange={event=>change('description')(event.target.value)} /></Field>
      <p className="card-detail">Leave SKU blank to generate a reference. Separate existing related SKUs with commas.</p>
      <Alert text={error} /><button className="button primary" disabled={busy}>{busy ? 'Saving…' : 'Save offering'}</button>
    </form>
  </Modal>;
}

export function Catalog() {
  const [params,setParams]=useSearchParams();
  const [list,setList]=useState<CatalogList|null>(null);
  const [request,setRequest]=useState(0);
  const [notice,setNotice]=useState('');
  const [error,setError]=useState('');
  const {state}=useLocation();
  const [modal,setModal]=useState<'add'|'import'|null>(state?.action==='add'?'add':null);
  const query=params.toString();
  useEffect(()=>{
    const controller=new AbortController();
    const timer=setTimeout(()=>{
      setError('');
      void api<CatalogList>('?'+query,'GET',undefined,controller.signal).then(setList).catch(failure=>{
        if(!controller.signal.aborted) setError(message(failure));
      });
    },150);
    return ()=>{clearTimeout(timer);controller.abort();};
  },[query,request]);
  const change=(key:string)=>(value:string)=>setParams(previous=>{
    const next=new URLSearchParams(previous);
    if(key!=='page') next.delete('page');
    if(value) next.set(key,value); else next.delete(key);
    return next;
  },{replace:key==='search'});
  const refreshed=(text:string)=>{setNotice(text);setRequest(value=>value+1);};
  return <>
    <Heading title="Products & Services" detail="Manage your catalog and its availability." actions={<div className="actions">
      <a className="button" href={'/api/offerings/export?'+query}>Export CSV</a>
      <button className="button" onClick={()=>setModal('import')}>Import CSV</button>
      <button className="button primary" onClick={()=>setModal('add')}>Add offering</button>
    </div>} />
    {notice && <p className="notice" role="status">{notice}</p>}
    <Alert text={error} />{error && <button className="button" onClick={()=>setRequest(value=>value+1)}>Retry</button>}
    {!list && !error && <Loading />}
    {list && <>
      <div className="metrics">{([['Total offerings',list.total],['Available',list.available],['Unavailable',list.unavailable]] as const).map(([title,value])=>
        <section className="card metric" key={title}><h2>{title}</h2><div className="metric-value">{value}</div></section>)}</div>
      <Card title="Offering catalog" detail={`${list.matched} matching offerings`}>
        <div className="customer-filters">
          <Field label="Search offerings"><input className="field" type="search" value={params.get('search')??''} placeholder="Name, SKU, category, or tags" onChange={event=>change('search')(event.target.value)} /></Field>
          <Filter label="Offering type" value={params.get('kind')??''} options={[[ '', 'All types'],...choices(offeringKinds)]} change={change('kind')} />
          <Filter label="Category" value={params.get('category')??''} options={[[ '', 'All categories'],...list.categories.map(category=>[category,category] as const)]} change={change('category')} />
          <Filter label="Availability" value={params.get('status')??''} options={[[ '', 'All statuses'],...choices([...offeringStatuses,'out-of-stock'])]} change={change('status')} />
          <Filter label="Sort by" value={params.get('sort')??'name'} options={[[ 'name','Name'],['code','Reference'],['price','Price within currency'],['updatedAt','Last modified']]} change={change('sort')} />
          <Filter label="Sort direction" value={params.get('direction')??'asc'} options={[[ 'asc','Ascending'],['desc','Descending']]} change={change('direction')} />
        </div>
        {list.records.length ? <Table label="Offerings" columns={['Offering','Type','Category','Price','Availability']} rows={list.records.map(item=>({id:item.id,cells:[
          <><Link className="text-link" to={'/offerings/'+encodeURIComponent(item.id)}>{item.name}</Link>{item.sampleData===1&&<span className="ml-2"><Badge tone="orange">Sample</Badge></span>}<small>{item.code}</small></>,
          optionLabel(item.kind),item.category||'—',item.priceMinor===null?'—':money(item.priceMinor,item.currency),
          <Badge tone={item.purchasable?'green':'neutral'}>{item.status==='available'&&!item.purchasable?'Out of stock':optionLabel(item.status)}</Badge>,
        ]}))} /> : <Empty title={list.total?'No matching offerings':'No offerings yet'} detail={list.total?'Adjust the search or filters.':'Add an offering or import a CSV.'} />}
        {list.pages>1 && <div className="actions"><button className="button" disabled={list.page===1} onClick={()=>change('page')(String(list.page-1))}>Previous</button>
          <span>Page {list.page} of {list.pages}</span><button className="button" disabled={list.page===list.pages} onClick={()=>change('page')(String(list.page+1))}>Next</button></div>}
      </Card>
    </>}
    {modal==='add' && <OfferingForm close={()=>setModal(null)} saved={()=>{setModal(null);refreshed('Offering added.');}} />}
    {modal==='import' && <CsvImporter resource="offerings" fields={catalogFields} labels={labels} close={()=>setModal(null)} done={refreshed}
      mapped={mapping=>mapping.includes('name')&&mapping.includes('kind')} mappingHelp="Map an offering name and type. Missing references are generated. Use existing SKUs for relationships." />}
  </>;
}

export function OfferingProfile() {
  const {offeringId=''}=useParams();
  const path='/'+encodeURIComponent(offeringId);
  const [data,setData]=useState<CatalogDetail|null>(null);
  const [modal,setModal]=useState<'edit'|'archive'|null>(null);
  const [request,setRequest]=useState(0);
  const [notice,setNotice]=useState('');
  const [error,setError]=useState('');
  const [archiveError,setArchiveError]=useState('');
  const [busy,setBusy]=useState(false);
  useEffect(()=>{
    const controller=new AbortController();
    setError('');
    void api<CatalogDetail>(path,'GET',undefined,controller.signal).then(setData).catch(failure=>{if(!controller.signal.aborted)setError(message(failure));});
    return ()=>controller.abort();
  },[path,request]);
  const saved=(text:string)=>{setNotice(text);setModal(null);setRequest(value=>value+1);};
  async function archive() {
    setBusy(true);setArchiveError('');
    try { await api(path+'/archive','POST',{confirm:true,revision:data?.offering.revision}); saved('Offering archived.'); }
    catch(failure) { setArchiveError(message(failure)); }
    finally {setBusy(false);}
  }
  const item=data?.offering;
  if(!item || !data) return <><Link className="text-link back-link" to="/offerings">Back to catalog</Link>{error?<Alert text={error}/>:<Loading/>}</>;
  const details=(keys:CatalogField[])=><dl className="definition">{keys.map(key=><div className="definition-row" key={key}><dt>{labels[key]}</dt><dd>{item[key]||'—'}</dd></div>)}</dl>;
  return <>
    <Link className="text-link back-link" to="/offerings">Back to catalog</Link>
    {item.sampleData===1&&<Badge tone="orange">Sample offering</Badge>}
    <Heading title={item.name} detail={`${optionLabel(item.kind)} · ${item.code}`} actions={<div className="actions">
      <button className="button" onClick={()=>setModal('edit')}>Edit offering</button>
      {item.status!=='archived' && <button className="button" onClick={()=>{setArchiveError('');setModal('archive');}}>Archive offering</button>}
    </div>} />
    {notice&&<p className="notice" role="status">{notice}</p>}<Alert text={error}/>
    <div className="dashboard-grid">
      <Card title="General information">{details(['description','category','tags'])}<dl className="definition"><dt>Created</dt><dd>{item.createdAt}</dd><dt>Last modified</dt><dd>{item.updatedAt}</dd></dl></Card>
      <Card title="Pricing and availability"><dl className="definition"><dt>Current price</dt><dd>{item.priceMinor===null?'—':money(item.priceMinor,item.currency)}</dd>
        <dt>Status</dt><dd><Badge tone={item.purchasable?'green':'neutral'}>{item.status==='available'&&!item.purchasable?'Out of stock':optionLabel(item.status)}</Badge></dd></dl>
        {details(['currency',...(item.kind==='subscription'?['billing' as const]:[]),...(item.kind==='physical'?['inventory' as const]:[])])}</Card>
      <Card title="Customer eligibility">{details(['audience','targetType','repeat','interval','ai'])}</Card>
      <Card title="Related offerings">{details(['complementary','upgrades'])}</Card>
    </div>
    <Card title="Associated customer transactions" detail="Amounts reflect the recorded transaction price.">
      {data.transactions.length ? <Table label="Associated transactions" columns={['Customer','Date','Quantity','Recorded total']} rows={data.transactions.map(entry=>({id:entry.id,
        cells:[entry.customer,entry.date.slice(0,10),entry.quantity,money(entry.amount,entry.currency)],
      }))} /> : <Empty title="No linked transactions" detail="Transactions linked to this offering will appear here." />}
    </Card>
    {modal==='edit'&&<OfferingForm item={item} close={()=>setModal(null)} saved={()=>saved('Offering updated.')} />}
    {modal==='archive'&&<Modal title="Archive offering?" close={busy?()=>{}:()=>setModal(null)}><div className="crm-form">
      <p>Archive {item.name}? Historical transactions will remain accessible.</p><Alert text={archiveError}/>
      <button className="button primary" disabled={busy} onClick={()=>void archive()}>Confirm archive</button>
    </div></Modal>}
  </>;
}
