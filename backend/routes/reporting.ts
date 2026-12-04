import { Router,json } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import type { AnalyticsReport } from '../../shared/workspace.ts';
import { atomic,getWorkspace } from '../src/customer-store.ts';
import { dateValue } from '../src/customer-validation.ts';
import { checkEditRevision } from '../src/edit-revision.ts';
import { ApiError } from '../src/http.ts';
import { validateWorkspacePreferences,workspacePreferences } from '../src/workspace-preferences.ts';

export function createReportingRouter(db:DatabaseSync) {
  const router=Router();
  router.get('/workspace-preferences',(_req,res)=>res.json({ok:true,data:workspacePreferences(db,getWorkspace(db)?.id)}));
  router.put('/workspace-preferences',json({limit:'8kb'}),(req,res)=>{
    const input=validateWorkspacePreferences(req.body);
    const data=atomic(db,()=>{
      const ws=getWorkspace(db,true)!.id;
      checkEditRevision(req.body,workspacePreferences(db,ws).revision,Boolean(res.locals.demo));
      const stored=db.prepare('SELECT policies_json FROM workspace_settings WHERE workspace_id=?').get(ws);
      const policies={...JSON.parse(String(stored?.policies_json??'{}')),journeyChannels:input.channels,
        minCommunicationGapDays:input.minimumGap,defaultJourneyDuration:input.defaultDuration,campaignExportFormat:input.exportFormat};
      db.prepare('UPDATE workspaces SET name=? WHERE id=?').run(input.name,ws);
      db.prepare(`INSERT INTO workspace_settings(workspace_id,industry,business_type,brand_description,brand_tone,currency,timezone,policies_json)
        VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(workspace_id) DO UPDATE SET industry=excluded.industry,business_type=excluded.business_type,
        brand_description=excluded.brand_description,brand_tone=excluded.brand_tone,currency=excluded.currency,
        timezone=excluded.timezone,policies_json=excluded.policies_json,updated_at=CURRENT_TIMESTAMP`).run(
        ws,input.industry,input.businessType,input.description,input.tone,input.currency,input.timezone,JSON.stringify(policies));
      db.prepare(`INSERT INTO segmentation_settings(workspace_id,rules_json,revision) VALUES (?,'{}',2)
        ON CONFLICT(workspace_id) DO UPDATE SET revision=revision+1,updated_at=CURRENT_TIMESTAMP`).run(ws);
      return workspacePreferences(db,ws);
    });
    res.json({ok:true,data});
  });
  router.get('/analytics',(req,res)=>{
    if(Object.keys(req.query).some(key=>key!=='from'&&key!=='to')) throw new ApiError(400,'REPORT_RANGE','Use a start and end date.');
    const from=req.query.from===undefined?'0001-01-01':dateValue(req.query.from);
    const to=req.query.to===undefined?'9999-12-31':dateValue(req.query.to);
    if(!from||!to||from>to) throw new ApiError(400,'REPORT_RANGE','Choose a valid date range.');
    const ws=getWorkspace(db)?.id??'';
    const people="FROM customers WHERE workspace_id=? AND deleted_at IS NULL AND date(created_at) BETWEEN ? AND ?";
    const sales=`WITH sales AS (
      SELECT p.currency,date(p.purchased_at) AS day,p.customer_id,coalesce(sum(i.amount_minor),0) AS minor
      FROM purchases p LEFT JOIN purchase_items i ON i.workspace_id=p.workspace_id AND i.purchase_id=p.id
      WHERE p.workspace_id=? AND p.status='completed' AND date(p.purchased_at) BETWEEN ? AND ? GROUP BY p.id
      UNION ALL SELECT currency,date(date),customer_id,amount_minor FROM customer_transactions
      WHERE workspace_id=? AND date(date) BETWEEN ? AND ?
    )`;
    const bindings=[ws,from,to,ws,from,to] as const;
    const usage=db.prepare(`SELECT count(*) AS requests,count(*) FILTER (WHERE status='complete') AS completed,
      sum(input_tokens) AS input,sum(output_tokens) AS output,sum(thinking_tokens) AS thinking,sum(cached_tokens) AS cached,
      coalesce(sum(retries),0) AS retries FROM ai_journey_requests WHERE workspace_id=? AND provider='gemini' AND status<>'copied'
      AND date(started_at/1000,'unixepoch') BETWEEN ? AND ?`).get(ws,from,to);
    const totals=db.prepare(sales+' SELECT count(*) AS transactions,count(DISTINCT customer_id) AS purchasers FROM sales').get(...bindings);
    const data={
      growth:db.prepare(`SELECT substr(created_at,1,7) AS month,count(*) AS customers ${people} GROUP BY month ORDER BY month`).all(ws,from,to),
      revenue:db.prepare(sales+' SELECT substr(day,1,7) AS month,currency,sum(minor) AS minor,count(*) AS transactions FROM sales GROUP BY month,currency ORDER BY month,currency').all(...bindings),
      averages:db.prepare(sales+' SELECT currency,round(avg(minor)) AS minor,count(*) AS transactions FROM sales GROUP BY currency ORDER BY currency').all(...bindings),
      sources:db.prepare(`SELECT coalesce(nullif(acquisition_source,''),'Unrecorded') AS label,count(*) AS count ${people} GROUP BY label ORDER BY count DESC,label`).all(ws,from,to),
      types:db.prepare(`SELECT customer_type AS label,count(*) AS count ${people} GROUP BY label ORDER BY label`).all(ws,from,to),
      offerings:db.prepare(`WITH items AS (
        SELECT i.offering_id AS id,i.quantity FROM purchase_items i JOIN purchases p
          ON p.workspace_id=i.workspace_id AND p.id=i.purchase_id
          WHERE p.workspace_id=? AND p.status='completed' AND date(p.purchased_at) BETWEEN ? AND ?
        UNION ALL SELECT offering_id,quantity FROM customer_transactions WHERE workspace_id=? AND date(date) BETWEEN ? AND ?
        ) SELECT o.name AS label,sum(items.quantity) AS count FROM items JOIN offerings o ON o.workspace_id=? AND o.id=items.id
        GROUP BY o.id ORDER BY count DESC,label`).all(...bindings,ws),
      journeys:db.prepare(`SELECT date(created_at) AS label,count(*) AS count FROM ai_journey_drafts
        WHERE workspace_id=? AND date(created_at) BETWEEN ? AND ? GROUP BY label ORDER BY label`).all(ws,from,to),
      campaignStatuses:db.prepare(`SELECT CASE WHEN c.archived_at IS NOT NULL THEN 'archived' ELSE coalesce(
          (SELECT p.status FROM campaign_plans p WHERE p.workspace_id=c.workspace_id AND p.campaign_id=c.id ORDER BY p.revision DESC LIMIT 1),
          (SELECT r.status FROM campaign_revisions r WHERE r.workspace_id=c.workspace_id AND r.campaign_id=c.id ORDER BY r.revision DESC LIMIT 1),'draft') END
        AS label,count(*) AS count FROM campaigns c WHERE c.workspace_id=? AND c.deleted_at IS NULL AND date(c.created_at) BETWEEN ? AND ?
        GROUP BY label ORDER BY label`).all(ws,from,to),
      purchasers:Number(totals?.purchasers??0),transactions:Number(totals?.transactions??0),usage,
    } as unknown as AnalyticsReport;
    res.json({ok:true,data});
  });
  return router;
}
