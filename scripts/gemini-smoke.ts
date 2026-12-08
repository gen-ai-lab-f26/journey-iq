import { randomUUID } from 'node:crypto';
import { geminiDeadlineMs } from '../backend/src/ai/provider.ts';
const audience=process.argv[2]??'ai-sample-new';
const objective=process.argv[3]??'onboarding';
const response = await fetch('http://127.0.0.1:5173/api/ai/journeys/generate', {
  method:'POST',
  headers:{ Origin:'http://127.0.0.1:5173', 'Content-Type':'application/json', 'Idempotency-Key':randomUUID() },
  body:JSON.stringify({ scenario:'fictional', audience:{type:'customer',id:audience},objective, duration:14, channel:'email', tone:'helpful' }),
  signal:AbortSignal.timeout(geminiDeadlineMs + 5000),
});
const result = await response.json();
if (!response.ok || result.data?.provider !== 'gemini') {
  console.error('Live Gemini verification failed:', response.status, result.error?.code ?? 'AI_UNEXPECTED_RESPONSE');
  process.exitCode = 1;
} else {
  console.log('Live Gemini fictional draft validated and saved.', { steps:result.data.steps.length });
}
