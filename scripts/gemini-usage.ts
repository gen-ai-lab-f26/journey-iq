import { DatabaseSync } from 'node:sqlite';
import { demoDirectory, readDemoFiles, validateDemoDatabase } from '../backend/src/demo-files.ts';
import { geminiModel } from '../backend/src/ai/provider.ts';

const { config, databasePath } = readDemoFiles(demoDirectory());
const db = new DatabaseSync(databasePath, { readOnly: true });
try {
  validateDemoDatabase(db, config);
  const rows = db.prepare(`SELECT started_at, model, provider, status, input_tokens, output_tokens, thinking_tokens,
    cached_tokens, duration_ms, retries FROM ai_journey_requests WHERE provider='gemini' ORDER BY started_at DESC LIMIT 30`).all();
  const measured = rows.filter(row => row.model === geminiModel && row.status === 'complete' &&
    typeof row.input_tokens === 'number' && typeof row.output_tokens === 'number').slice(0,10);
  const numbers = process.argv.slice(2).map(Number);
  if (numbers.length && (numbers.length !== 5 || numbers.some(value => !Number.isFinite(value) || value < 0))) {
    throw new Error('Supply input, output, and cached USD per million tokens, monthly journeys per user, and monthly hosting USD.');
  }
  const [input,output,cached,runs,hosting] = numbers;
  let estimate = null;
  if (numbers.length && measured.length === 10) {
    const perJourney = measured.reduce((cost,row) => {
      const cachedCount = Math.min(Number(row.input_tokens), Number(row.cached_tokens ?? 0));
      return cost + ((Number(row.input_tokens)-cachedCount)*input + cachedCount*cached +
        (Number(row.output_tokens)+Number(row.thinking_tokens ?? 0))*output)/1_000_000;
    },0)/10;
    const ai = 50*runs*perJourney;
    estimate = { users:50, journeysPerUser:runs, perJourneyUsd:perJourney, commercialAiUsd:ai,
      hostingUsd:hosting, totalUsd:ai+hosting, perUserUsd:(ai+hosting)/50 };
  }
  console.log(JSON.stringify({ requests:rows, representativeRunsMeasured:measured.length, estimate,
    basis:'Commercial estimate for successful drafts only. Failed attempts, free quota, tax, and cache storage can change actual costs.' },null,2));
} finally { db.close(); }
