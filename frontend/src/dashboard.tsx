import { Activity, ArrowUpRight, Boxes, CircleDollarSign, Route, ShieldAlert, Users } from 'lucide-react';
import { Link } from 'react-router';
import { lazy, Suspense } from 'react';
import { lifecycleLabels, type WorkspaceView } from '../../shared/workspace.ts';
import { Badge, Card, Empty, Heading, money } from './ui.tsx';

function customerCount(data: WorkspaceView) {
  return data.lifecycle.reduce((total, row) => total + row.count, 0);
}

export function LifecycleDistribution({ data }: { data: WorkspaceView }) {
  const total = customerCount(data);
  if (!total) return <Empty title="No lifecycle data" detail="Lifecycle distribution appears when customer records are available." />;
  return <ul className="distribution">{Object.entries(lifecycleLabels).map(([key, label]) => {
    const count = data.lifecycle.find(item => item.stage === key)?.count ?? 0;
    return <li key={key}><span>{label}</span><progress max={total} value={count} aria-label={label} /><strong>{count}</strong></li>;
  })}</ul>;
}

const Chart = lazy(() => import('./growth-chart.tsx'));

function GrowthChart({ data }: { data: WorkspaceView }) {
  if (!data.growth.length) return <Empty title="No customer history" detail="Monthly additions appear when customer records are available." />;
  return <Suspense fallback={<p className="card-detail" role="status">Loading chart…</p>}><Chart growth={data.growth} /></Suspense>;
}

function Revenue({ data }: { data: WorkspaceView }) {
  return data.revenue.length ? <>{data.revenue.map(item => <span key={item.currency}>{money(item.minor, item.currency)}</span>)}</> : '—';
}

export function Overview({ data, connected }: { data: WorkspaceView; connected: boolean | null }) {
  const atRisk = data.lifecycle.find(item => item.stage === 'at-risk')?.count ?? 0;
  const metrics = [
    { label: 'Total customers', value: customerCount(data), icon: Users },
    { label: 'Recorded revenue', value: <Revenue data={data} />, icon: CircleDollarSign },
    { label: 'At-risk customers', value: atRisk, icon: ShieldAlert },
    { label: 'Saved journeys', value: data.journeys, icon: Route },
  ];
  return <>
    <Heading title="Overview" detail="Monitor customer health and engagement activity." actions={<Badge tone={connected ? 'green' : 'neutral'}>{connected ? 'API and database connected' : connected === null ? 'Checking connection' : 'Connection check failed'}</Badge>} />
    <div className="metrics">{metrics.map(({ label, value, icon: Icon }) => <section className="card metric" key={label}><span className="metric-icon"><Icon size={18} aria-hidden="true" /></span><h2>{label}</h2><div className="metric-value">{value}</div></section>)}</div>
    <div className="dashboard-grid">
      <Card title="Customer growth" detail="Customer records added by month"><GrowthChart data={data} /></Card>
      <Card title="Lifecycle distribution" detail="Current customers by recorded stage"><LifecycleDistribution data={data} /></Card>
      <Card title="Recent activity">{data.activity.length ? <ul className="activity-list">{data.activity.map(event => <li key={event.id}><Activity size={16} aria-hidden="true" /><span>{event.label}</span><time>{event.time}</time></li>)}</ul> :
        <Empty title="No activity recorded" detail="Workspace activity will appear here when it is recorded." />}</Card>
      <Card title="JourneyIQ Intelligence">{atRisk > 0
        ? <div className="insight"><ShieldAlert size={20} aria-hidden="true" /><div><strong>{atRisk} at-risk {atRisk === 1 ? 'customer' : 'customers'}</strong><p>Based on the lifecycle stage saved in customer records.</p><Link to="/customers?lifecycle=at-risk" className="text-link">Review at-risk customers <ArrowUpRight size={14} /></Link></div></div>
        : <Empty title="No lifecycle alerts" detail="This panel flags customers with a recorded at-risk stage." />}</Card>
    </div>
    <Card title="Quick actions"><div className="actions"><Link className="button" to="/customers"><Users size={16} /> Browse customers</Link><Link className="button" to="/offerings"><Boxes size={16} /> View catalog</Link><Link className="button" to="/journeys"><Route size={16} /> Open Journey Builder</Link></div></Card>
  </>;
}

export function Analytics({ data }: { data: WorkspaceView }) {
  return <><Heading title="Analytics" detail="Explore recorded customer and business metrics." /><div className="dashboard-grid">
    <Card title="Customer growth" detail="Customer records added by month"><GrowthChart data={data} /></Card>
    <Card title="Lifecycle distribution"><LifecycleDistribution data={data} /></Card>
    <Card title="Recorded revenue" detail="Completed purchases, grouped by currency">
      {data.revenue.length ? <div className="metric-value"><Revenue data={data} /></div> : <Empty title="No completed purchases" detail="Recorded revenue appears after completed purchase data is available." />}
    </Card>
    <Card title="Campaign statuses">{data.campaigns.length ? <ul className="simple-list">{Object.entries(data.campaigns.reduce<Record<string, number>>((counts, item) => ({ ...counts, [item.status]: (counts[item.status] ?? 0) + 1 }), {})).map(([status, count]) => <li key={status}>{status.replaceAll('_', ' ')} <strong>{count}</strong></li>)}</ul> : <Empty title="No campaign history" detail="Saved campaigns will populate this breakdown." />}</Card>
  </div></>;
}
