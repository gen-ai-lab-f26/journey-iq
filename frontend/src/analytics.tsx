import { lazy,Suspense,useEffect,useState } from 'react';
import type { ApiResponse } from '../../shared/api.ts';
import { behavioralLabels } from '../../shared/segments.ts';
import type { AnalyticsReport,WorkspaceView } from '../../shared/workspace.ts';
import { LifecycleDistribution } from './dashboard.tsx';
import { Alert,Card,Empty,Field,Heading,Loading,Table,money, enumLabel } from './ui.tsx';

const Chart=lazy(()=>import('./growth-chart.tsx'));

export function Analytics({data}:{data:WorkspaceView}){
  const [report,setReport]=useState<AnalyticsReport>();
  const [range,setRange]=useState({from:'',to:''});
  const [query,setQuery]=useState('');
  const [request,setRequest]=useState(0);
  const [error,setError]=useState('');
  const [loading,setLoading]=useState(true);
  useEffect(()=>{
    const controller=new AbortController();
    setLoading(true);setError('');
    void fetch('/api/analytics?'+query,{signal:controller.signal})
      .then(response=>response.json() as Promise<ApiResponse<AnalyticsReport>>)
      .then(payload=>{if(payload.ok)setReport(payload.data);else setError(payload.error.message);})
      .catch(()=>{if(!controller.signal.aborted)setError('Analytics could not be loaded.');})
      .finally(()=>{if(!controller.signal.aborted)setLoading(false);});
    return ()=>controller.abort();
  },[query,request]);
  const breakdown=(title:string,rows:{label:string;count:number}[],column='Count')=><Card title={title}>
    {rows.length?<Table label={title} columns={['Category',column]} rows={rows.map((row,index)=>({id:String(index),cells:[row.label,row.count]}))}/>:
      <Empty title="No recorded data" detail="This breakdown will appear when matching records are available."/>}
  </Card>;
  return <><Heading title="Analytics" detail="Review recorded activity and current customer segments."/>
    <Card title="Reporting period" detail="Dates filter activity and creation counts. Lifecycle and behavioral segments reflect current records.">
      <form onSubmit={event=>{event.preventDefault();const params=new URLSearchParams();if(range.from)params.set('from',range.from);if(range.to)params.set('to',range.to);setQuery(params.toString());setRequest(value=>value+1);}}>
        <div className="form-grid">
          <Field label="From"><input className="field" type="date" max={range.to||undefined} value={range.from} onChange={event=>setRange({...range,from:event.target.value})}/></Field>
          <Field label="To"><input className="field" type="date" min={range.from||undefined} value={range.to} onChange={event=>setRange({...range,to:event.target.value})}/></Field>
        </div>
        <button className="button primary mt-3" disabled={loading}>Apply dates</button>
      </form>
    </Card>
    <Alert text={error}/>{loading&&<Loading/>}
    {report&&!loading&&!error&&<div className="dashboard-grid">
      <Card title="Customer growth">{report.growth.length?<Suspense fallback={<Loading/>}><Chart growth={report.growth}/></Suspense>:<Empty title="No new customers" detail="No active customers were added in this period."/>}</Card>
      <Card title="Current lifecycle distribution"><LifecycleDistribution data={data}/></Card>
      {breakdown('Current behavioral segments',Object.entries(data.behaviors).map(([key,count])=>({label:behavioralLabels[key as keyof typeof behavioralLabels],count:count??0})))}
      <Card title="Recorded revenue by month">{report.revenue.length?<Table label="Monthly revenue by currency" columns={['Month','Revenue','Transactions']} rows={report.revenue.map(row=>({id:row.month+row.currency,cells:[row.month,money(row.minor,row.currency),row.transactions]}))}/>:<Empty title="No transactions" detail="There are no recorded sales in this period."/>}</Card>
      <Card title="Average transaction value and frequency">
        {report.averages.length?<Table label="Average recorded transaction value" columns={['Currency','Average value','Transactions']} rows={report.averages.map(row=>({id:row.currency,cells:[row.currency,money(row.minor,row.currency),row.transactions]}))}/>:<Empty title="No transaction averages" detail="Record a transaction to calculate this metric."/>}
        {report.purchasers>0&&<p>{(report.transactions/report.purchasers).toFixed(2)} recorded transactions per purchasing customer in the period.</p>}
      </Card>
      {breakdown('Customer acquisition sources',report.sources)}
      {breakdown('Customer types',report.types.map(row=>({...row,label:enumLabel(row.label)})))}
      {breakdown('Offering popularity',report.offerings,'Recorded quantity')}
      {breakdown('Saved journeys by date',report.journeys)}
      {breakdown('Campaign status',report.campaignStatuses.map(row=>({...row,label:enumLabel(row.label)})))}
      <Card title="Gemini usage" detail="Live requests only. Missing provider metrics are shown as unavailable.">
        <dl className="definition"><dt>Requests</dt><dd>{report.usage.requests}</dd><dt>Completed</dt><dd>{report.usage.completed}</dd>
          <dt>Input tokens</dt><dd>{report.usage.input??'Unavailable'}</dd><dt>Output tokens</dt><dd>{report.usage.output??'Unavailable'}</dd>
          <dt>Thinking tokens</dt><dd>{report.usage.thinking??'Unavailable'}</dd><dt>Cached tokens</dt><dd>{report.usage.cached??'Unavailable'}</dd><dt>Retries</dt><dd>{report.usage.retries}</dd></dl>
      </Card>
    </div>}
  </>;
}
