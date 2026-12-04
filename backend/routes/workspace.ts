import { Router } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import type { ApiResponse } from '../../shared/api.ts';
import { workspaceSections, type WorkspaceView } from '../../shared/workspace.ts';
import { listSegments, segmentationSnapshot } from '../src/segmentation.ts';
import type { Behavior, CalculatedLifecycle } from '../../shared/segments.ts';
import { ApiError, validateEmptyRequest } from '../src/http.ts';

export function createWorkspaceRouter(database: DatabaseSync) {
  const router = Router();
  router.get(['/workspace', '/workspace/:section'], validateEmptyRequest, (request, response) => {
    const section = request.params.section;
    if (section !== undefined && (typeof section !== 'string' || !workspaceSections.some(value => value === section))) {
      throw new ApiError(404, 'NOT_FOUND', 'This workspace section does not exist.');
    }
    const includes = (...sections: string[]) => !section || sections.includes(section);
    const metrics = includes('overview', 'analytics');
    const workspace = database.prepare(`
      SELECT w.id, w.name, w.is_fictional AS fictional, w.team_mode AS teamMode, coalesce(s.currency, 'USD') AS currency,
             coalesce(s.timezone, 'UTC') AS timezone, s.industry, s.brand_tone AS tone
      FROM workspaces w LEFT JOIN workspace_settings s ON s.workspace_id = w.id
      ORDER BY w.is_fictional, w.created_at, w.id LIMIT 1
    `).get() as (NonNullable<WorkspaceView['workspace']> & { id: string }) | undefined;
    const view: WorkspaceView = {
      workspace: null, customers: [], offerings: [], segments: [], campaigns: [],
      activity: [], growth: [], revenue: [], journeys: 0, lifecycle: [], behaviors: {},
    };
    if (workspace) {
      const { id, ...summary } = workspace;
      view.workspace = summary;
      if (includes('journeys')) view.customers = database.prepare(`
        SELECT c.id, c.external_ref AS reference, c.display_name AS name, c.company,
               coalesce(c.lifecycle, 'unknown') AS lifecycle, c.created_at AS createdAt,
               coalesce(m.status, 'unknown') AS emailConsent
        FROM customers c LEFT JOIN marketing_consents m
          ON m.workspace_id = c.workspace_id AND m.customer_id = c.id AND m.channel = 'email'
        WHERE c.workspace_id = ? AND c.deleted_at IS NULL ORDER BY c.display_name, c.external_ref
      `).all(id) as WorkspaceView['customers'];
      if (includes('offerings')) view.offerings = database.prepare(`
        SELECT id, code, name, kind, category, price_minor AS price, currency, CASE WHEN archived_at IS NULL AND discontinued=0 THEN available ELSE 0 END AS available, inventory
        FROM offerings WHERE workspace_id = ? ORDER BY name
      `).all(id) as WorkspaceView['offerings'];
      if (metrics || includes('segments', 'journeys')) {
        const summary = listSegments(segmentationSnapshot(database,id));
        view.lifecycle = summary.filter(segment=>segment.kind==='lifecycle')
          .map(segment=>({stage:segment.id.slice(10) as CalculatedLifecycle,count:segment.count}));
        view.behaviors = Object.fromEntries(summary.filter(segment=>segment.kind==='behavioral')
          .map(segment=>[segment.id.slice(9) as Behavior,segment.count]));
        if (includes('segments','journeys')) view.segments = summary.map(({id,name})=>({id,name}));
      }
      if (includes('campaigns', 'analytics', 'overview')) view.campaigns = database.prepare(`
        SELECT c.id, c.name, CASE WHEN c.archived_at IS NOT NULL THEN 'archived'
          ELSE coalesce((SELECT p.status FROM campaign_plans p WHERE p.workspace_id=c.workspace_id AND p.campaign_id=c.id ORDER BY p.revision DESC LIMIT 1),(SELECT r.status FROM campaign_revisions r
            WHERE r.workspace_id = c.workspace_id AND r.campaign_id = c.id ORDER BY r.revision DESC LIMIT 1), 'draft') END AS status
        FROM campaigns c WHERE c.workspace_id = ? AND c.deleted_at IS NULL ORDER BY c.created_at DESC, c.id
      `).all(id) as WorkspaceView['campaigns'];
      if (includes('overview')) {
        const counts=database.prepare(`SELECT count(*) AS total,count(*) FILTER (WHERE available=1 AND discontinued=0
          AND (kind<>'physical' OR inventory IS NULL OR inventory>0)) AS available
          FROM offerings WHERE workspace_id=? AND archived_at IS NULL`).get(id);
        view.catalog={total:Number(counts?.total??0),available:Number(counts?.available??0)};
      }
      if (includes('overview')) view.activity = database.prepare(`
        SELECT id, replace(event_type, '_', ' ') AS label, occurred_at AS time
        FROM activity_history WHERE workspace_id = ? ORDER BY occurred_at DESC, id LIMIT 5
      `).all(id) as WorkspaceView['activity'];
      if (metrics) view.growth = database.prepare(`
        SELECT strftime('%Y-%m', created_at) AS month, count(*) AS customers
        FROM customers WHERE workspace_id = ? AND deleted_at IS NULL AND date(created_at) IS NOT NULL
        GROUP BY month ORDER BY month
      `).all(id) as WorkspaceView['growth'];
      if (metrics) view.revenue = database.prepare(`
        SELECT currency, sum(amount_minor) AS minor FROM (
          SELECT p.currency, i.amount_minor FROM purchases p JOIN purchase_items i
            ON p.workspace_id = i.workspace_id AND p.id = i.purchase_id
          WHERE p.workspace_id = ? AND p.status = 'completed'
          UNION ALL SELECT currency, amount_minor FROM customer_transactions WHERE workspace_id = ?
        ) GROUP BY currency ORDER BY currency
      `).all(id, id) as WorkspaceView['revenue'];
      if (includes('overview')) view.journeys = Number(database.prepare('SELECT (SELECT count(*) FROM journeys WHERE workspace_id = ?) + (SELECT count(*) FROM ai_journey_drafts WHERE workspace_id = ? AND archived_at IS NULL) AS total').get(id,id)?.total);
    }
    const body: ApiResponse<WorkspaceView> = { ok: true, data: view };
    response.json(body);
  });
  return router;
}
