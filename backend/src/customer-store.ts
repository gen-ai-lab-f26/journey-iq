import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { channels, type CustomerInput, type CustomerProfileData, type CustomerRecord } from '../../shared/customers.ts';
import { ApiError } from './http.ts';

type Workspace = { id: string; fictional: number };
const selectFields = `SELECT c.id, c.revision, c.sample_data AS sampleData, c.external_ref AS reference, c.display_name AS name, c.first_name AS firstName,
  c.last_name AS lastName, c.company, c.job_title AS jobTitle, c.website, c.customer_type AS type, c.location,
  c.acquisition_source AS source, c.lifecycle, c.lead_status AS leadStatus, c.tags_json AS tags, c.preferred_channel AS preferredChannel,
  c.notes, c.created_at AS createdAt, c.updated_at AS updatedAt,
  (SELECT value FROM customer_preferences WHERE workspace_id=c.workspace_id AND customer_id=c.id AND preference='general') AS preferences,
  ${['email', 'phone'].map(channel => `(SELECT address FROM customer_contacts WHERE workspace_id=c.workspace_id AND customer_id=c.id AND channel='${channel}' ORDER BY address LIMIT 1) AS ${channel}`).join(', ')},
  ${channels.map(channel => `(SELECT CASE status WHEN 'revoked' THEN 'denied' ELSE status END FROM marketing_consents WHERE workspace_id=c.workspace_id AND customer_id=c.id AND channel='${channel}') AS ${channel}Consent`).join(', ')}
  FROM customers c WHERE c.workspace_id=? AND c.deleted_at IS NULL`;

function record(row: Record<string, unknown>) {
  const normalized = Object.fromEntries(Object.entries(row).map(([key, value]) => [key, value ?? '']));
  const tags: unknown = JSON.parse(String(normalized.tags));
  normalized.tags = Array.isArray(tags) ? tags.join(', ') : '';
  for (const channel of channels) normalized[`${channel}Consent`] ||= 'unknown';
  normalized.name ||= normalized.reference;
  return normalized as CustomerRecord;
}

export function getWorkspace(db: DatabaseSync, create = false) {
  const workspace = db.prepare('SELECT id, is_fictional AS fictional FROM workspaces ORDER BY is_fictional, created_at, id LIMIT 1').get() as Workspace | undefined;
  if (workspace || !create) return workspace;
  const id = randomUUID();
  db.prepare('INSERT INTO workspaces(id,name) VALUES (?,?)').run(id, 'Local workspace');
  db.prepare('INSERT INTO workspace_settings(workspace_id) VALUES (?)').run(id);
  return { id, fictional: 0 };
}

export function atomic<T>(db: DatabaseSync, run: () => T) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = run();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

export function records(db: DatabaseSync, workspace: string) {
  return db.prepare(selectFields + ' ORDER BY c.id').all(workspace).map(record);
}

export function findCustomer(db: DatabaseSync, workspace: string, id: string) {
  const row = db.prepare(selectFields + ' AND c.id=?').get(workspace, id);
  if (!row) throw new ApiError(404, 'CUSTOMER_NOT_FOUND', 'Customer record was not found.');
  return record(row);
}

export function duplicate(db: DatabaseSync, workspace: string, customer: CustomerInput, id = '') {
  return Boolean(db.prepare(`SELECT 1 FROM customers c WHERE c.workspace_id=? AND c.id<>? AND
    (lower(c.external_ref)=lower(?) OR (c.deleted_at IS NULL AND ?<>'' AND EXISTS (
      SELECT 1 FROM customer_contacts WHERE workspace_id=c.workspace_id AND customer_id=c.id
        AND channel='email' AND lower(address)=lower(?)))) LIMIT 1`).get(workspace, id, customer.reference, customer.email, customer.email));
}

export function activity(db: DatabaseSync, workspace: string, customer: string, event: string) {
  db.prepare('INSERT INTO activity_history(workspace_id,id,event_type,details_json) VALUES (?,?,?,?)')
    .run(workspace, randomUUID(), event, JSON.stringify({ customerId: customer }));
}

export function saveCustomer(db: DatabaseSync, workspace: string, input: CustomerInput, existing?: string) {
  if (existing) findCustomer(db, workspace, existing);
  if (duplicate(db, workspace, input, existing)) throw new ApiError(409, 'DUPLICATE_CUSTOMER', 'A customer already uses this reference or email.');
  const id = existing ?? randomUUID();
  const { reference, firstName, lastName, company, jobTitle, website, type, location, source, lifecycle, leadStatus, preferredChannel, notes, tags } = input;
  const displayName = [firstName, lastName].filter(Boolean).join(' ') || company;
  const fields = [reference, displayName, firstName, lastName, company, jobTitle, website, type, location, source, lifecycle || null, leadStatus || null, preferredChannel || null, notes,
    JSON.stringify([...new Set(tags.split(',').map(tag => tag.trim()).filter(Boolean))])];
  if (existing) {
    db.prepare(`UPDATE customers SET external_ref=?,display_name=?,first_name=?,last_name=?,company=?,job_title=?,website=?,customer_type=?,location=?,
      acquisition_source=?,lifecycle=?,lead_status=?,preferred_channel=?,notes=?,tags_json=?,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE workspace_id=? AND id=?`)
      .run(...fields, workspace, id);
  } else {
    db.prepare(`INSERT INTO customers(external_ref,display_name,first_name,last_name,company,job_title,website,customer_type,location,acquisition_source,
      lifecycle,lead_status,preferred_channel,notes,tags_json,workspace_id,id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(...fields, workspace, id);
  }
  for (const channel of ['email', 'phone'] as const) {
    db.prepare('DELETE FROM customer_contacts WHERE workspace_id=? AND customer_id=? AND channel=?').run(workspace, id, channel);
    if (input[channel]) db.prepare('INSERT INTO customer_contacts(workspace_id,customer_id,channel,address) VALUES (?,?,?,?)').run(workspace, id, channel, input[channel]);
  }
  for (const channel of channels) {
    const value = input[`${channel}Consent`];
    db.prepare(`INSERT INTO marketing_consents(workspace_id,customer_id,channel,status,provenance) VALUES (?,?,?,?, 'manual')
      ON CONFLICT(workspace_id,customer_id,channel) DO UPDATE SET status=excluded.status,provenance=excluded.provenance,effective_at=CURRENT_TIMESTAMP
      WHERE marketing_consents.status<>excluded.status`).run(workspace, id, channel, value === 'denied' ? 'revoked' : value);
  }
  db.prepare(`INSERT INTO customer_preferences(workspace_id,customer_id,preference,value) VALUES (?,?,'general',?)
    ON CONFLICT(workspace_id,customer_id,preference) DO UPDATE SET value=excluded.value,updated_at=CURRENT_TIMESTAMP`).run(workspace, id, input.preferences);
  activity(db, workspace, id, existing ? 'customer_updated' : 'customer_created');
  return findCustomer(db, workspace, id);
}

export function profile(db: DatabaseSync, workspace: string, id: string): CustomerProfileData {
  const customer = findCustomer(db, workspace, id);
  return {
    customer,
    transactions: db.prepare(`SELECT 'manual:' || t.id AS id,'manual:' || t.id AS transactionId,t.date,t.description,t.quantity,t.amount_minor AS amount,t.currency,t.notes,o.name AS offering
      FROM customer_transactions t LEFT JOIN offerings o ON o.workspace_id=t.workspace_id AND o.id=t.offering_id
      WHERE t.workspace_id=? AND t.customer_id=?
      UNION ALL SELECT 'purchase:' || p.id || ':' || i.line_number,'purchase:' || p.id,p.purchased_at,o.name,i.quantity,i.amount_minor,p.currency,NULL,o.name
      FROM purchases p JOIN purchase_items i ON i.workspace_id=p.workspace_id AND i.purchase_id=p.id
      JOIN offerings o ON o.workspace_id=i.workspace_id AND o.id=i.offering_id
      WHERE p.workspace_id=? AND p.customer_id=? AND p.status='completed' ORDER BY date DESC,id`)
      .all(workspace,id,workspace,id) as CustomerProfileData['transactions'],
    interactions: db.prepare(`SELECT id,occurred_at AS date,coalesce(channel,kind) AS channel,coalesce(description,kind) AS description,notes
      FROM customer_interactions WHERE workspace_id=? AND customer_id=? ORDER BY occurred_at DESC,id`).all(workspace,id) as CustomerProfileData['interactions'],
    notes: db.prepare('SELECT id, created_at AS date, body AS description, NULL AS notes FROM customer_notes WHERE workspace_id=? AND customer_id=? ORDER BY created_at DESC,id').all(workspace,id) as CustomerProfileData['notes'],
    journeys: db.prepare('SELECT id,objective FROM journeys WHERE workspace_id=? AND customer_id=? ORDER BY created_at DESC,id').all(workspace,id) as CustomerProfileData['journeys'],
    campaigns: db.prepare(`SELECT DISTINCT c.id,c.name FROM campaigns c JOIN campaign_revisions r ON r.workspace_id=c.workspace_id AND r.campaign_id=c.id
      JOIN journeys j ON j.workspace_id=r.workspace_id AND j.id=r.journey_id WHERE c.workspace_id=? AND j.customer_id=? ORDER BY c.name`).all(workspace,id) as CustomerProfileData['campaigns'],
    activity: db.prepare(`SELECT id,replace(event_type,'_',' ') AS description,occurred_at AS date FROM activity_history
      WHERE workspace_id=? AND json_extract(details_json,'$.customerId')=? ORDER BY occurred_at DESC,id LIMIT 30`).all(workspace,id) as CustomerProfileData['activity'],
  };
}
