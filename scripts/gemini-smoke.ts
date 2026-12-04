import { randomUUID } from 'node:crypto';
const response = await fetch('http://127.0.0.1:5173/api/ai/journeys/generate', {
  method:'POST',
  headers:{ Origin:'http://127.0.0.1:5173', 'Content-Type':'application/json', 'Idempotency-Key':randomUUID() },
  body:JSON.stringify({ scenario:'fictional', objective:'retention', duration:14, channel:'email', tone:'helpful' }),
  signal:AbortSignal.timeout(16000),
});
const result = await response.json();
if (!response.ok || result.data?.provider !== 'gemini') {
  console.error('Live Gemini verification failed:', response.status, result.error?.code ?? 'AI_UNEXPECTED_RESPONSE');
  process.exitCode = 1;
} else {
  console.log('Live Gemini fictional draft validated and saved.', { steps:result.data.steps.length });
}
