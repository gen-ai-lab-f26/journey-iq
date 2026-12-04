import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { billingFrequencies, catalogFields, currencyDigits, offeringKinds, offeringStatuses, type CatalogDetail, type CatalogInput, type CatalogRecord } from '../../shared/offerings.ts';
import { choice, invalid, object, string } from './customer-validation.ts';
import { ApiError } from './http.ts';

const kindAliases: Record<string, string> = {
  product: 'physical', physicalproduct: 'physical', digitalproduct: 'digital', recurring: 'subscription',
};
const normalize = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, '');

export function booleanValue(value: string, label: string, fallback: boolean) {
  if (!value) return fallback;
  if (['true','yes','1','enabled'].includes(value.toLowerCase())) return true;
  if (['false','no','0','disabled'].includes(value.toLowerCase())) return false;
  invalid(`Invalid ${label}. Use yes or no.`);
}

export function catalogInput(value: unknown) {
  const body = object(value);
  const input = Object.fromEntries(catalogFields.map(key => [key, string(body[key], key, ['description','audience','tags','complementary','upgrades'].includes(key) ? 4000 : 250)])) as CatalogInput;
  if (!input.name) invalid('Offering name is required.');
  input.kind = choice(kindAliases[normalize(input.kind)] ?? input.kind.toLowerCase(), offeringKinds, 'offering type');
  input.currency = (input.currency || 'USD').toUpperCase();
  if (!/^[A-Z]{3}$/.test(input.currency) || !Intl.supportedValuesOf('currency').includes(input.currency)) invalid('Use a supported three-letter currency code.');
  const decimals = currencyDigits(input.currency);
  let priceMinor: number | null = null;
  if (input.price) {
    if (!/^\d+(\.\d+)?$/.test(input.price)) invalid('Price must be a non-negative number.');
    const [major, minor = ''] = input.price.split('.');
    if (minor.length > decimals) invalid(`Price accepts up to ${decimals} decimal places for ${input.currency}.`);
    priceMinor = Number(major + minor.padEnd(decimals, '0'));
    if (!Number.isSafeInteger(priceMinor) || priceMinor > 100000000000) invalid('Price is too large.');
  }
  function positiveInteger(text: string, label: string, minimum: number) {
    if (!text) return null;
    const number = Number(text);
    if (!/^\d+$/.test(text) || !Number.isSafeInteger(number) || number < minimum || number > 1000000000) invalid(`Invalid ${label}.`);
    return number;
  }
  const inventory = positiveInteger(input.inventory, 'inventory', 0);
  if (inventory !== null && input.kind !== 'physical') invalid('Inventory applies to physical products.');
  const interval = positiveInteger(input.interval, 'repurchase interval', 1);
  const repeat = booleanValue(input.repeat, 'repeat eligibility', false);
  if (interval !== null && !repeat) invalid('Enable repeat purchases to set an interval.');
  input.billing = choice(input.billing.toLowerCase(), ['', ...billingFrequencies], 'billing frequency');
  if (input.billing && input.kind !== 'subscription') invalid('Billing frequency applies to subscriptions.');
  input.status = choice(input.status.toLowerCase() || 'available', offeringStatuses, 'availability status');
  input.targetType = choice(input.targetType.toLowerCase(), ['', 'individual','business'], 'target customer type');
  return { input, priceMinor, inventory, interval, repeat, ai: booleanValue(input.ai, 'AI eligibility', true) };
}

const select = `SELECT o.id,o.revision,o.sample_data AS sampleData,o.code,o.name,o.kind,o.category,o.description,o.price_minor AS priceMinor,o.currency,
  o.billing_frequency AS billing,o.inventory,o.audience,o.target_type AS targetType,o.tags,o.interval_days AS interval,
  o.repeat_eligible AS repeatFlag,o.ai_eligible AS aiFlag,o.created_at AS createdAt,o.updated_at AS updatedAt,
  CASE WHEN o.archived_at IS NOT NULL THEN 'archived' WHEN o.discontinued=1 THEN 'discontinued'
       WHEN o.available=0 THEN 'unavailable' ELSE 'available' END AS status,
  (SELECT group_concat(t.code, ', ') FROM offering_relationships r JOIN offerings t ON t.workspace_id=r.workspace_id AND t.id=r.related_id
    WHERE r.workspace_id=o.workspace_id AND r.offering_id=o.id AND r.kind='complementary') AS complementary,
  (SELECT group_concat(t.code, ', ') FROM offering_relationships r JOIN offerings t ON t.workspace_id=r.workspace_id AND t.id=r.related_id
    WHERE r.workspace_id=o.workspace_id AND r.offering_id=o.id AND r.kind='upgrade') AS upgrades
  FROM offerings o WHERE o.workspace_id=?`;

function record(row: Record<string, unknown>): CatalogRecord {
  const result = Object.fromEntries(Object.entries(row).map(([key,value]) => [key, value ?? '']));
  const price = row.priceMinor === null ? '' : (Number(row.priceMinor) / 10 ** currencyDigits(String(row.currency))).toFixed(currencyDigits(String(row.currency)));
  return { ...result, price, priceMinor: row.priceMinor as number | null,
    inventory: String(row.inventory ?? ''), interval: String(row.interval ?? ''),
    repeat: row.repeatFlag ? 'yes' : 'no', ai: row.aiFlag ? 'yes' : 'no',
    purchasable: row.status === 'available' && (row.kind !== 'physical' || row.inventory !== 0),
  } as CatalogRecord;
}

export function catalogRecords(db: DatabaseSync, workspace: string) {
  return db.prepare(select + ' ORDER BY o.id').all(workspace).map(record);
}

export function findOffering(db: DatabaseSync, workspace: string, id: string) {
  const item = db.prepare(select + ' AND o.id=?').get(workspace,id);
  if (!item) throw new ApiError(404, 'OFFERING_NOT_FOUND', 'Offering was not found.');
  return record(item);
}

export function duplicateOffering(db: DatabaseSync, workspace: string, code: string, id = '') {
  return Boolean(code && db.prepare('SELECT 1 FROM offerings WHERE workspace_id=? AND lower(code)=lower(?) AND id<>?').get(workspace,code,id));
}

export function relationshipTargets(db: DatabaseSync, workspace: string, id: string, codes: string, kind: 'complementary' | 'upgrade') {
  const refs = [...new Set(codes.split(',').map(code => code.trim().toLowerCase()).filter(Boolean))];
  return refs.map(code => {
    const target = db.prepare('SELECT id FROM offerings WHERE workspace_id=? AND lower(code)=?').get(workspace,code)?.id as string | undefined;
    if (!target) invalid(`Related offering ${code} was not found.`);
    if (target === id) invalid('An offering cannot link to itself.');
    if (kind === 'upgrade' && db.prepare(`WITH RECURSIVE reach(id) AS (
      SELECT ? UNION SELECT r.related_id FROM offering_relationships r JOIN reach ON r.offering_id=reach.id
      WHERE r.workspace_id=? AND r.kind='upgrade'
    ) SELECT 1 FROM reach WHERE id=?`).get(target,workspace,id)) invalid('Upgrade options cannot form a cycle.');
    return target;
  });
}

export function saveOffering(db: DatabaseSync, workspace: string, values: ReturnType<typeof catalogInput>, id: string = randomUUID(), exists = false) {
  const { input, inventory, priceMinor, interval, repeat, ai } = values;
  if (exists) findOffering(db,workspace,id);
  const code = input.code || id;
  if (code.includes(',')) invalid('Offering references cannot contain commas.');
  if (duplicateOffering(db,workspace,code,id)) throw new ApiError(409, 'DUPLICATE_OFFERING', 'This offering reference already exists.');
  const links = (['complementary','upgrade'] as const).map(kind => ({
    kind, targets: relationshipTargets(db,workspace,id,kind === 'upgrade' ? input.upgrades : input.complementary,kind),
  }));
  const fields = [code,input.name,input.kind,input.category,input.description,priceMinor,input.currency,inventory,
    Number(input.status === 'available'),Number(repeat),input.billing || null,Number(input.status === 'discontinued'),
    input.audience,input.targetType || null,input.tags,interval,Number(ai),input.status === 'archived' ? new Date().toISOString() : null];
  if (exists) db.prepare(`UPDATE offerings SET code=?,name=?,kind=?,category=?,description=?,price_minor=?,currency=?,inventory=?,available=?,
    repeat_eligible=?,billing_frequency=?,discontinued=?,audience=?,target_type=?,tags=?,interval_days=?,ai_eligible=?,archived_at=?,
    revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE workspace_id=? AND id=?`).run(...fields,workspace,id);
  else db.prepare(`INSERT INTO offerings(code,name,kind,category,description,price_minor,currency,inventory,available,repeat_eligible,
    billing_frequency,discontinued,audience,target_type,tags,interval_days,ai_eligible,archived_at,workspace_id,id)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(...fields,workspace,id);
  db.prepare('DELETE FROM offering_relationships WHERE workspace_id=? AND offering_id=?').run(workspace,id);
  const add = db.prepare('INSERT INTO offering_relationships(workspace_id,offering_id,related_id,kind) VALUES (?,?,?,?)');
  for (const {kind,targets} of links) for (const target of targets) add.run(workspace,id,target,kind);
  return findOffering(db,workspace,id);
}

export function catalogDetail(db: DatabaseSync, workspace: string, id: string): CatalogDetail {
  return {
    offering: findOffering(db,workspace,id),
    transactions: db.prepare(`SELECT 'manual:'||t.id AS id,t.customer_id AS customerId,
        coalesce(c.display_name,c.external_ref) AS customer,t.date,t.amount_minor AS amount,t.currency,t.quantity
      FROM customer_transactions t JOIN customers c ON c.workspace_id=t.workspace_id AND c.id=t.customer_id
      WHERE t.workspace_id=? AND t.offering_id=?
      UNION ALL SELECT 'purchase:'||p.id||':'||i.line_number,p.customer_id,coalesce(c.display_name,c.external_ref),
        p.purchased_at,i.amount_minor,p.currency,i.quantity
      FROM purchase_items i JOIN purchases p ON p.workspace_id=i.workspace_id AND p.id=i.purchase_id
      JOIN customers c ON c.workspace_id=p.workspace_id AND c.id=p.customer_id
      WHERE i.workspace_id=? AND i.offering_id=? AND p.status='completed' ORDER BY date DESC,id
    `).all(workspace,id,workspace,id) as CatalogDetail['transactions'],
  };
}
