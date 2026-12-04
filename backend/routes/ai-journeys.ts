import { createHash, randomUUID } from 'node:crypto';
import { Router, json } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import type { JourneyDraft } from '../../shared/journeys.ts';
import { prepareFictionalContext } from '../src/ai/context.ts';
import type { JourneyProvider, TokenUsage } from '../src/ai/provider.ts';
import { readJourneyRequest, validateJourney } from '../src/ai/schema.ts';
import { atomic, getWorkspace } from '../src/customer-store.ts';
import { ApiError, validateEmptyRequest } from '../src/http.ts';

export function createAiJourneysRouter(db: DatabaseSync, provider: JourneyProvider) {
  const router = Router();
  const workspaceId = () => {
    const workspace = getWorkspace(db);
    if (!workspace) throw new ApiError(422, 'AI_CONTEXT_MISSING', 'Open a Team Workspace before generating a draft.');
    return workspace.id;
  };
  router.use('/ai/journeys', (_request, response, next) => {
    if (!response.locals.demo || !(response.locals.demo.local || response.locals.demo.edge || response.locals.demo.session)) {
      next(new ApiError(404, 'NOT_FOUND', 'This endpoint does not exist.'));
      return;
    }
    next();
  });
  router.get('/ai/journeys', validateEmptyRequest, (_request, response) => {
    const rows = db.prepare('SELECT draft_json FROM ai_journey_drafts WHERE workspace_id=? ORDER BY created_at DESC, rowid DESC LIMIT 20').all(workspaceId());
    response.json({ ok: true, data: rows.map(row => JSON.parse(String(row.draft_json))) });
  });
  const parseJson = json({ limit: '2kb' });
  router.post('/ai/journeys/generate', (request, response, next) => {
    parseJson(request, response, error => {
      if (error) next(new ApiError(error.status === 413 ? 413 : 400,'AI_INVALID_INPUT','Provide a valid, small JSON request.'));
      else next();
    });
  }, async (request, response) => {
    if (Object.keys(request.query).length) throw new ApiError(400, 'AI_INVALID_INPUT', 'Query parameters are unsupported.');
    const input = readJourneyRequest(request.body);
    const id = request.get('Idempotency-Key');
    if (!id || !/^[\da-f-]{36}$/i.test(id)) throw new ApiError(400, 'AI_REQUEST_ID', 'A generation request ID is required.');
    const workspace = workspaceId();
    const fingerprint = createHash('sha256').update(JSON.stringify([input.scenario, input.objective, input.channel, input.duration, input.tone])).digest('hex');
    const existing = db.prepare(`SELECT r.fingerprint,d.draft_json FROM ai_journey_requests r LEFT JOIN ai_journey_drafts d
      ON d.workspace_id=r.workspace_id AND d.request_id=r.id WHERE r.workspace_id=? AND r.id=?`).get(workspace,id);
    if (existing) {
      if (existing.fingerprint === fingerprint && existing.draft_json) {
        response.json({ ok: true, data: JSON.parse(String(existing.draft_json)) });
        return;
      }
      throw new ApiError(409, 'AI_DUPLICATE', 'This generation request has already been used.');
    }
    provider.check();
    const context = prepareFictionalContext(input);
    const started = Date.now();
    atomic(db, () => {
      const counts = db.prepare(`SELECT count(*) AS day, count(*) FILTER (WHERE started_at>?) AS minute,
        count(*) FILTER (WHERE started_at>? AND (fingerprint=? OR status='pending')) AS duplicates
        FROM ai_journey_requests WHERE workspace_id=? AND provider=? AND started_at>?`)
        .get(started-60000,started-15000,fingerprint,workspace,provider.name,started-86400000)!;
      if (Number(counts.duplicates)) throw new ApiError(409, 'AI_DUPLICATE', 'A recent generation is already in progress or used the same settings.');
      if (Number(counts.minute) >= 2 || Number(counts.day) >= 10) throw new ApiError(429, 'AI_WORKSPACE_LIMIT', 'The shared workspace has reached its generation limit. Try again later.');
      db.prepare(`INSERT INTO ai_journey_requests (workspace_id,id,fingerprint,provider,model,started_at,status)
        VALUES (?,?,?,?,?,?,'pending')`).run(workspace,id,fingerprint,provider.name,provider.model,started);
    });
    let usage: TokenUsage = {};
    const finish = (status: string) => db.prepare(`UPDATE ai_journey_requests SET status=?,input_tokens=?,output_tokens=?,
      thinking_tokens=?,cached_tokens=?,duration_ms=? WHERE workspace_id=? AND id=?`).run(status,
      usage.input ?? null, usage.output ?? null, usage.thinking ?? null, usage.cached ?? null, Date.now()-started,workspace,id);
    try {
      const result = await provider.generate(context.input);
      usage = result.usage;
      if (!result.text) throw new ApiError(502, result.status ?? 'AI_INCOMPLETE', 'Gemini did not return a complete draft. Try a different objective or shorter duration.');
      const draft = validateJourney(result.text,input,context.eligible,context.minimumGap);
      const stored: JourneyDraft = { ...draft, id: randomUUID(), provider: provider.name, scenario: 'fictional', status: 'draft',
        humanReview: 'Verify claims, assumptions, suggested timing, factual accuracy, and marketing copy before any use.',
        steps: draft.steps.map((step,index) => ({ ...step, id: randomUUID(), number:index+1, validation:'requires-human-review' })),
      };
      atomic(db, () => {
        db.prepare('INSERT INTO ai_journey_drafts (workspace_id,id,request_id,draft_json) VALUES (?,?,?,?)')
          .run(workspace,stored.id,id,JSON.stringify(stored));
        finish('complete');
      });
      response.status(201).json({ ok: true, data: stored });
    } catch (error) {
      finish(error instanceof ApiError ? error.code : 'AI_INTERNAL');
      throw error;
    }
  });
  return router;
}
