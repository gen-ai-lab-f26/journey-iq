import { useState } from 'react';
import { Link } from 'react-router';
import { lifecycleLabels, type WorkspaceView } from '../../shared/workspace.ts';
import { Badge, Card, Empty, Field, Heading, Table, money } from './ui.tsx';

export function Segments({ data }: { data: WorkspaceView }) {
  return <><Heading title="Segments" detail="Explore audiences by recorded lifecycle stage." /><div className="dashboard-grid">
    <Card title="Lifecycle categories" detail="Membership reflects the stage saved on each record.">
      <ul className="simple-list">{Object.entries(lifecycleLabels).map(([key, label]) => <li key={key}><Link className="text-link" to={`/customers?lifecycle=${key}`}>{label}</Link><Badge>{data.lifecycle.find(item => item.stage === key)?.count ?? 0} customers</Badge></li>)}</ul>
    </Card>
    <div className="stack"><Card title="Saved segments">{data.segments.length ? <ul className="simple-list">{data.segments.map(segment => <li key={segment.id}>{segment.name}</li>)}</ul> : <Empty title="No saved segments" detail="Defined audiences will appear here." />}</Card>
    <Card title="Custom segmentation"><Empty title="Rule builder under development" detail="Custom filters and calculated memberships will be available in a later stage." /></Card></div>
  </div></>;
}

export function JourneyBuilder({ data }: { data: WorkspaceView }) {
  const [audience, setAudience] = useState('customer');
  return <><Heading title="AI Journey Builder" detail="Plan an audience, engagement objective, and review process." actions={<Badge>Planning preview</Badge>} />
    <div className="workflow-grid"><Card title="Journey setup" detail="Selections are local to this preview. Journey generation is under development.">
      <div className="form-grid">
        <Field label="Audience type"><select className="field" value={audience} onChange={event => setAudience(event.target.value)}><option value="customer">Individual customer</option><option value="segment">Saved segment</option></select></Field>
        <Field label={audience === 'customer' ? 'Customer' : 'Segment'}><select key={audience} className="field" defaultValue=""><option value="">Select an audience</option>{(audience === 'customer' ? data.customers : data.segments).map(item => <option key={item.id} value={item.id}>{item.name ?? item.id}</option>)}</select></Field>
        <Field label="Campaign objective"><select className="field">{['Onboarding', 'Retention', 'Re-engagement', 'Cross-selling', 'Upselling', 'Lead conversion'].map(value => <option key={value}>{value}</option>)}</select></Field>
        <Field label="Communication channel"><select className="field"><option>Email</option></select></Field>
        <Field label="Duration in days"><input className="field" type="number" min={1} max={30} defaultValue={14} /></Field>
        <Field label="Brand tone"><input className="field" defaultValue={data.workspace?.tone ?? ''} placeholder="Choose a tone" /></Field>
      </div>
    </Card><div className="stack">
      <Card title="Journey timeline"><Empty title="No journey steps to review" detail="Generated actions, messages, and timing will appear here." /></Card>
      <Card title="Human review"><p className="card-detail">Review the audience, offer, message, and timing before approving a journey.</p><Badge>Review workflow under development</Badge></Card>
    </div></div>
  </>;
}

export function Campaigns({ data }: { data: WorkspaceView }) {
  const [selected, setSelected] = useState('');
  const campaign = data.campaigns.find(item => item.id === selected);
  return <><Heading title="Campaigns" detail="Browse saved campaigns and their recorded review status." /><div className="workflow-grid">
    <Card title="Campaign register">{data.campaigns.length ? <Table label="Campaigns" columns={['Campaign', 'Status']} rows={data.campaigns.map(item => ({ id: item.id, cells: [
      <button className="text-link" onClick={() => setSelected(item.id)}>{item.name}</button>, <Badge tone={item.status === 'approved' ? 'green' : 'neutral'}>{item.status.replaceAll('_', ' ')}</Badge>,
    ] }))} /> : <Empty title="No campaigns saved" detail="Campaign records will appear here once available." />}</Card>
    <Card title="Review and approval">{campaign ? <><p className="card-detail">{campaign.name}</p><Badge>{campaign.status.replaceAll('_', ' ')}</Badge><p className="card-detail mt-3">Editing and approval are under development.</p></> : <Empty title="No campaign selected" detail="Select a saved campaign to see its status. Approval controls are under development." />}</Card>
  </div></>;
}

export function Offerings({ data }: { data: WorkspaceView }) {
  const [kind, setKind] = useState('');
  const items = data.offerings.filter(item => !kind || item.kind === kind);
  return <><Heading title="Products & Services" detail="Browse the offerings and availability saved in this workspace." actions={<Badge>Read only</Badge>} />
    <Card title="Offering catalog">
      <div className="toolbar"><Field label="Offering type"><select className="field" value={kind} onChange={event => setKind(event.target.value)}><option value="">All types</option><option value="physical">Physical product</option><option value="digital">Digital product</option><option value="service">Service</option><option value="subscription">Subscription</option></select></Field></div>
      {items.length ? <Table label="Offering catalog" columns={['Offering', 'Category', 'Type', 'Price', 'Availability']} rows={items.map(item => {
        const available = item.available && item.inventory !== 0;
        return { id: item.id, cells: [<><strong>{item.name}</strong><small>{item.code}</small></>, item.category ?? '—', item.kind, item.price === null ? '—' : money(item.price, item.currency), <Badge tone={available ? 'green' : 'neutral'}>{available ? 'Available' : 'Unavailable'}</Badge>] };
      })} /> : <Empty title={kind ? 'No matching offerings' : 'No offerings saved'} detail={kind ? 'Select another offering type.' : 'Saved products and services will appear here.'} />}
    </Card>
  </>;
}

export function Settings({ data }: { data: WorkspaceView }) {
  return <><Heading title="Settings" detail="View company, brand, and workspace preferences." actions={<Badge>Read only</Badge>} /><div className="dashboard-grid">
    <Card title="Company information"><dl className="definition"><dt>Company name</dt><dd>{data.workspace?.name ?? '—'}</dd><dt>Industry</dt><dd>{data.workspace?.industry ?? '—'}</dd></dl></Card>
    <Card title="Business preferences"><dl className="definition"><dt>Currency</dt><dd>{data.workspace?.currency ?? '—'}</dd><dt>Timezone</dt><dd>{data.workspace?.timezone ?? '—'}</dd></dl></Card>
    <Card title="Brand settings"><dl className="definition"><dt>Brand tone</dt><dd>{data.workspace?.tone ?? '—'}</dd></dl></Card>
    <Card title="Segmentation and communication"><Empty title="Policy controls under development" detail="Lifecycle thresholds, channel preferences, and frequency limits will be configurable here." /></Card>
  </div></>;
}
