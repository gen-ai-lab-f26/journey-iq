import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { type WorkspaceView } from '../../shared/workspace.ts';
import { AiPreview } from './ai-preview.tsx';
import { SegmentationSettingsForm } from './segments.tsx';
import { Badge, Card, Empty, Field, Heading, Table } from './ui.tsx';

export function JourneyBuilder({ data }: { data: WorkspaceView }) {
  const [params] = useSearchParams();
  const selected = params.get('segment') ?? '';
  const [audience, setAudience] = useState(selected ? 'segment' : 'customer');
  return <><Heading title="AI Journey Builder" detail="Plan an audience, engagement objective, and review process." actions={<Badge>Planning preview</Badge>} />
    <div className="workflow-grid"><Card title="Journey setup" detail="CRM audience selection is a planning preview. Generation below uses the fictional scenario.">
      <div className="form-grid">
        <Field label="Audience type"><select className="field" value={audience} onChange={event => setAudience(event.target.value)}><option value="customer">Individual customer</option><option value="segment">Saved segment</option></select></Field>
        <Field label={audience === 'customer' ? 'Customer' : 'Segment'}><select key={audience} className="field" defaultValue={audience==='segment' ? selected : ''}><option value="">Select an audience</option>{(audience === 'customer' ? data.customers : data.segments).map(item => <option key={item.id} value={item.id}>{item.name ?? item.id}</option>)}</select></Field>
        <Field label="Campaign objective"><select className="field">{['Onboarding', 'Retention', 'Re-engagement', 'Cross-selling', 'Upselling', 'Lead conversion'].map(value => <option key={value}>{value}</option>)}</select></Field>
        <Field label="Communication channel"><select className="field"><option>Email</option></select></Field>
        <Field label="Duration in days"><input className="field" type="number" min={1} max={30} defaultValue={14} /></Field>
        <Field label="Brand tone"><input className="field" defaultValue={data.workspace?.tone ?? ''} placeholder="Choose a tone" /></Field>
      </div>
    </Card><div className="stack">
      <AiPreview />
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

export function Settings({ data, refresh }: { data: WorkspaceView; refresh:()=>void }) {
  return <><Heading title="Settings" detail="Configure segmentation and review workspace preferences." /><div className="dashboard-grid">
    <Card title="Company information"><dl className="definition"><dt>Company name</dt><dd>{data.workspace?.name ?? '—'}</dd><dt>Industry</dt><dd>{data.workspace?.industry ?? '—'}</dd></dl></Card>
    <Card title="Business preferences"><dl className="definition"><dt>Currency</dt><dd>{data.workspace?.currency ?? '—'}</dd><dt>Timezone</dt><dd>{data.workspace?.timezone ?? '—'}</dd></dl></Card>
    <Card title="Brand settings"><dl className="definition"><dt>Brand tone</dt><dd>{data.workspace?.tone ?? '—'}</dd></dl></Card>
    <SegmentationSettingsForm refresh={refresh}/>
  </div></>;
}
