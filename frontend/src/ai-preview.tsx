import { useEffect, useState } from 'react';
import type { ApiResponse } from '../../shared/api.ts';
import { journeyObjectives, journeyTones, type JourneyChannel, type JourneyDraft, type JourneyObjective, type JourneyRequest } from '../../shared/journeys.ts';
import { Badge, Card, Field } from './ui.tsx';

const initial: JourneyRequest = { scenario: 'fictional', objective: 'retention', channel: 'email', duration: 14, tone: 'helpful' };
const label = (value: string) => value.replaceAll('-', ' ');

export function AiPreview() {
  const [settings, setSettings] = useState(initial);
  const [draft, setDraft] = useState<JourneyDraft>();
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    void fetch('/api/ai/journeys', { signal: controller.signal })
      .then(response => response.json() as Promise<ApiResponse<JourneyDraft[]>>)
      .then(payload => { if (payload.ok && !controller.signal.aborted) setDraft(current => current ?? payload.data[0]); })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  return <Card title="Fictional Gemini scenario" detail="Generate a draft from a fictional audience and catalog. CRM records stay in JourneyIQ.">
    <form onSubmit={async event => {
      event.preventDefault();
      if (busy) return;
      setBusy(true);
      setStatus('');
      try {
        const response = await fetch('/api/ai/journeys/generate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Idempotency-Key': crypto.randomUUID() },
          body: JSON.stringify(settings),
        });
        const payload: ApiResponse<JourneyDraft> = await response.json();
        if (!payload.ok) { setStatus(payload.error.message); return; }
        setDraft(payload.data);
        setStatus('Draft saved to the Team Workspace.');
      } catch { setStatus('Generation was unavailable. Check your connection and retry manually.'); }
      finally { setBusy(false); }
    }}>
      <div className="form-grid">
        <Field label="Objective"><select className="field" value={settings.objective} onChange={event => setSettings({ ...settings, objective: event.target.value as JourneyObjective })}>
          {journeyObjectives.map(value => <option key={value} value={value}>{label(value)}</option>)}
        </select></Field>
        <Field label="Channel"><select className="field" value={settings.channel} onChange={event => setSettings({ ...settings, channel: event.target.value as JourneyChannel })}>
          <option value="email">Email</option><option value="sms">SMS</option>
        </select></Field>
        <Field label="Duration in days"><input className="field" type="number" required min={7} max={30} value={settings.duration} onChange={event => setSettings({ ...settings, duration: event.target.valueAsNumber })} /></Field>
        <Field label="Tone"><select className="field" value={settings.tone} onChange={event => setSettings({ ...settings, tone: event.target.value as JourneyRequest['tone'] })}>
          {journeyTones.map(value => <option key={value} value={value}>{value}</option>)}
        </select></Field>
      </div>
      <button className="button mt-3" disabled={busy} type="submit">{busy ? 'Generating…' : 'Generate fictional draft'}</button>
      <p role="status" className="card-detail">{status}</p>
    </form>
    {draft && <section className="stack" aria-label="Most recent fictional draft">
      <div><Badge>{draft.provider === 'mock' ? 'Mock test output' : 'Gemini draft'}</Badge><h3>{draft.title}</h3><p>{draft.strategy}</p><p>{draft.humanReview}</p></div>
      <ol>{draft.steps.map(step => <li key={step.id}><strong>Day {step.day} · {step.channel} · {step.title}</strong><p>{step.message}</p></li>)}</ol>
    </section>}
  </Card>;
}
