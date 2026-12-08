import { Activity, ArrowUpRight, Boxes, CircleDollarSign, Route, ShieldAlert, Users } from 'lucide-react';
import { Link } from 'react-router';
import { lazy, Suspense } from 'react';
import { type WorkspaceView } from '../../shared/workspace.ts';
import { calculatedLabels } from '../../shared/segments.ts';
import { Badge, Card, Empty, Heading, money, enumLabel } from './ui.tsx';

function customerCount(data: WorkspaceView) {
  return data.lifecycle.reduce((total, row) => total + row.count, 0);
}

export function LifecycleDistribution({ data }: { data: WorkspaceView }) {
  const total = customerCount(data);
  if (!total) return <Empty title="No lifecycle data" detail="Lifecycle distribution appears when customer records are available." />;
  return <ul className="distribution">{Object.entries(calculatedLabels).map(([key, label]) => {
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
  const inactive = data.lifecycle.find(item => item.stage === 'inactive')?.count ?? 0;
  const highValue = data.behaviors['high-value'] ?? 0;
  const metrics = [
    { label: 'Total customers', value: customerCount(data), icon: Users },
    { label: 'Recorded revenue', value: <Revenue data={data} />, icon: CircleDollarSign },
    { label: 'At-risk customers', value: atRisk, icon: ShieldAlert },
    { label: 'Inactive customers', value: inactive, icon: Users },
    { label: 'High-value customers', value: highValue, icon: CircleDollarSign },
    { label: 'Saved journeys', value: data.journeys, icon: Route },
    { label: 'Catalog offerings', value: data.catalog?.total ?? 0, icon: Boxes },
    { label: 'Available offerings', value: data.catalog?.available ?? 0, icon: Boxes },
  ];
  return <>
    <Heading title="Overview" detail="Monitor customer health and engagement activity." actions={<Badge tone={connected ? 'green' : 'neutral'}>{connected ? 'API and database connected' : connected === null ? 'Checking connection' : 'Connection check failed'}</Badge>} />
    <div className="metrics">{metrics.map(({ label, value, icon: Icon }) => <section className="card metric" key={label}><span className="metric-icon"><Icon size={18} aria-hidden="true" /></span><h2>{label}</h2><div className="metric-value">{value}</div></section>)}</div>
    <div className="dashboard-grid">
      <Card title="Customer growth" detail="Customer records added by month"><GrowthChart data={data} /></Card>
      <Card title="Lifecycle distribution" detail="Calculated lifecycle stages"><LifecycleDistribution data={data} /></Card>
      <Card title="Campaign statuses">{data.campaigns.length?<ul className="simple-list">{[...new Set(data.campaigns.map(item=>item.status))].map(status=><li key={status}>{enumLabel(status)} <strong>{data.campaigns.filter(item=>item.status===status).length}</strong></li>)}</ul>:<Empty title="No campaigns yet" detail="Campaign statuses appear after creation."/>}</Card>
      <Card title="Recent activity">{data.activity.length ? <ul className="activity-list">{data.activity.map(event => <li key={event.id}><Activity size={16} aria-hidden="true" /><span>{event.label}</span><time>{event.time}</time></li>)}</ul> :
        <Empty title="No activity recorded" detail="Workspace activity will appear here when it is recorded." />}</Card>
      <Card title="JourneyIQ Intelligence" detail="Rule-based engagement opportunities">
        {atRisk || inactive || highValue ? <ul className="simple-list">
          {atRisk > 0 && <li><Link className="text-link" to="/segments/lifecycle-at-risk">Review {atRisk} at-risk customers <ArrowUpRight size={14}/></Link></li>}
          {inactive > 0 && <li><Link className="text-link" to="/segments/lifecycle-inactive">Review {inactive} inactive customers <ArrowUpRight size={14}/></Link></li>}
          {highValue > 0 && <li><Link className="text-link" to="/segments/behavior-high-value">Review {highValue} high-value customers <ArrowUpRight size={14}/></Link></li>}
        </ul> : <Empty title="No lifecycle alerts" detail="Opportunities appear when customers meet the configured rules."/>}
      </Card>
    </div>
    <Card title="Quick actions"><div className="actions">
      <Link className="button" to="/customers" state={{action:'add'}}><Users size={16}/> Add customer</Link>
      <Link className="button" to="/customers" state={{action:'import'}}>Import customers</Link>
      <Link className="button" to="/segments" state={{action:'add'}}>Create segment</Link>
      <Link className="button" to="/offerings" state={{action:'add'}}><Boxes size={16}/> Add offering</Link>
      <Link className="button" to="/journeys"><Route size={16}/> Generate journey</Link>
      <Link className="button" to="/campaigns">Review campaigns</Link>
    </div></Card>
  </>;
}
