import type { DatabaseSync } from 'node:sqlite';
import { behavioralLabels, calculatedLabels, conditionFields, defaultRules, operatorLabels,
  type Behavior, type CalculatedLifecycle, type Condition, type ConditionField, type Consent,
  type CustomerSegmentation, type SegmentDefinition, type SegmentMember, type SegmentSummary, type SegmentationSettings } from '../../shared/segments.ts';
import { channels } from '../../shared/customers.ts';
import { ApiError } from './http.ts';
import { integer, invalid, object, string } from './customer-validation.ts';

const day = 86400000;
export const daysSince = (asOf: string, date: string) => (Date.parse(asOf) - Date.parse(date)) / day;
export function workspaceDate(timezone: string, now = new Date()) {
  const parts = new Intl.DateTimeFormat('en', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  const part = (key: string) => parts.find(entry => entry.type === key)?.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}

export function readSegmentationSettings(db: DatabaseSync, workspace?: string): SegmentationSettings {
  const row = workspace && db.prepare(`SELECT coalesce(w.currency,'USD') AS currency,coalesce(w.timezone,'UTC') AS timezone,s.rules_json,s.revision
    FROM workspaces a LEFT JOIN workspace_settings w ON w.workspace_id=a.id
    LEFT JOIN segmentation_settings s ON s.workspace_id=a.id WHERE a.id=?`).get(workspace);
  const timezone = String(row ? row.timezone : 'UTC');
  let normalizedTimezone = timezone;
  try { workspaceDate(timezone); } catch { normalizedTimezone = 'UTC'; }
  return { currency: String(row ? row.currency : 'USD'), timezone: normalizedTimezone, revision: Number(row ? row.revision ?? 1 : 1),
    rules: { ...defaultRules, ...(row && row.rules_json ? JSON.parse(String(row.rules_json)) : {}) } };
}

export function validateSegmentationSettings(input: unknown) {
  const body = object(input);
  const raw = object(body.rules);
  const currency = string(body.currency, 'Currency', 3).toUpperCase();
  if (!Intl.supportedValuesOf('currency').includes(currency)) invalid('Choose a supported workspace currency.');
  const rules = { ...defaultRules };
  for (const key of Object.keys(rules) as (keyof typeof rules)[]) {
    rules[key] = integer(raw[key], key, 1, key === 'highValueMinor' ? 100000000000 : 36500);
  }
  if (!(rules.newDays <= rules.activeDays && rules.activeDays < rules.riskDays && rules.riskDays < rules.inactiveDays)) {
    invalid('Use new days ≤ active days < at-risk days < inactive days.');
  }
  if (rules.loyaltyPurchases < 2 || rules.frequencyPurchases < 2) invalid('Loyalty and frequent purchase thresholds must be at least two.');
  return { currency, rules };
}

type CustomerRow = { id:string; name:string; reference:string; type:string; company:string|null; location:string|null; source:string|null;
  tags:string; preferred:string|null; created:string|null; manual:string|null; lead:string|null };
type Purchase = { customerId:string; id:string; date:string|null; kind:string|null; offeringId:string|null; currency:string; amount:number|null };
type Interaction = { customerId:string; date:string|null; channel:string; kind:string };
type CustomerFacts = {
  customer: CustomerRow; tags: string[]; purchases: Purchase[]; interactions: Interaction[]; offeringIds: string[];
  firstPurchase: string | null; latestPurchase: string | null; latestInteraction: string | null;
  completed: number; recentPurchases: number; recentInteractions: number; spending: number | null;
  subscription: boolean | null; consent: Record<string,Consent>;
};
type Classification = { stage: CalculatedLifecycle; reasons: string[]; behaviors: CustomerSegmentation['behaviors']; opportunities: string[] };
type CustomRow = { id:string; name:string; description:string|null; rules:string; revision:number };
export type SegmentationSnapshot = { settings: SegmentationSettings; asOf: string;
  customers: { facts: CustomerFacts; result: Classification }[]; custom: CustomRow[] };

function grouped<T extends {customerId:string}>(rows: T[]) {
  const result = new Map<string,T[]>();
  for (const row of rows) {
    const list = result.get(row.customerId);
    if (list) list.push(row); else result.set(row.customerId,[row]);
  }
  return result;
}
function dates(values: {date:string|null}[]) {
  return values.flatMap(value => value.date ? [value.date] : []).sort();
}

function classify(facts: CustomerFacts, settings: SegmentationSettings, asOf: string): Classification {
  const rules = settings.rules;
  const days = facts.latestPurchase ? daysSince(asOf,facts.latestPurchase) : null;
  const firstAge = facts.firstPurchase ? daysSince(asOf,facts.firstPurchase) : null;
  const behaviors: Classification['behaviors'] = [];
  const qualify = (key: Behavior, reason: string) => behaviors.push({ key, reason });
  if (facts.spending !== null && facts.spending >= rules.highValueMinor) qualify('high-value', `Recorded spending meets the ${settings.currency} threshold.`);
  if (facts.recentPurchases >= rules.frequencyPurchases) qualify('frequent', `${facts.recentPurchases} completed purchases in the last ${rules.frequencyDays} days.`);
  if (facts.subscription) qualify('subscription', 'A completed purchase links to a subscription offering.');
  const consented = channels.filter(channel => facts.consent[channel] === 'granted');
  if (consented.length) qualify('consented', `Recorded consent granted for ${consented.join(', ')}.`);
  qualify(facts.customer.type === 'business' ? 'b2b' : 'b2c', `Recorded customer type is ${facts.customer.type}.`);
  const stage = (value: CalculatedLifecycle, reason: string, opportunity?: string): Classification => ({
    stage:value, reasons:[reason], behaviors, opportunities:opportunity ? [opportunity] : [],
  });
  if (!facts.completed) {
    if (facts.customer.lead || facts.tags.some(tag => /^(lead|prospect)$/i.test(tag))) {
      return stage('prospect','Lead or prospect is explicitly recorded; no completed purchase is recorded.','Review lead conversion opportunities.');
    }
    const created = facts.customer.created;
    const registered = created && created <= asOf ? ` Customer record created ${created}.` : '';
    return stage('unclassified','No completed purchase or explicit lead or prospect status is recorded.' + registered);
  }
  if (days === null) return stage('unclassified','Completed purchases have no usable dates.');
  if (days >= rules.inactiveDays) return stage('inactive', `Last recorded purchase was ${days} days ago.`, 'Review a re-engagement opportunity.');
  if (days >= rules.riskDays) return stage('at-risk', `Last recorded purchase was ${days} days ago.`, 'Review a retention opportunity.');
  if (firstAge !== null && firstAge <= rules.newDays && facts.completed === 1) {
    return stage('new', `First completed purchase was ${firstAge} days ago.`, 'Review an onboarding opportunity.');
  }
  if (days <= rules.activeDays && facts.completed >= rules.loyaltyPurchases) {
    return stage('loyal', `${facts.completed} completed purchases and last purchase within ${rules.activeDays} days.`, 'Review eligible complementary offerings.');
  }
  if (days <= rules.activeDays) return stage('active', `Last recorded purchase was ${days} days ago, within the active window.`);
  if (facts.recentInteractions >= rules.engagementCount) {
    return stage('active', `${facts.recentInteractions} recorded interactions meet the engagement threshold before the at-risk boundary.`);
  }
  return stage('unclassified','Last purchase falls between the active window and the at-risk threshold, with insufficient recorded engagement.');
}

export function segmentationSnapshot(db: DatabaseSync, workspace?: string, date?: string): SegmentationSnapshot {
  const settings = readSegmentationSettings(db,workspace);
  const asOf = date ?? workspaceDate(settings.timezone);
  if (!workspace) return { settings, asOf, customers:[], custom:[] };
  const people = db.prepare(`SELECT id,coalesce(display_name,external_ref) AS name,external_ref AS reference,customer_type AS type,
    company,location,acquisition_source AS source,tags_json AS tags,preferred_channel AS preferred,date(created_at) AS created,
    lifecycle AS manual,lead_status AS lead FROM customers WHERE workspace_id=? AND deleted_at IS NULL ORDER BY name,id`)
    .all(workspace) as CustomerRow[];
  const purchases = grouped(db.prepare(`SELECT customer_id AS customerId,'manual:' || t.id AS id,date(t.date) AS date,
    o.kind,t.offering_id AS offeringId,t.currency,t.amount_minor AS amount
    FROM customer_transactions t LEFT JOIN offerings o ON o.workspace_id=t.workspace_id AND o.id=t.offering_id WHERE t.workspace_id=?
    UNION ALL SELECT p.customer_id,'order:' || p.id,date(p.purchased_at),o.kind,i.offering_id,p.currency,i.amount_minor
    FROM purchases p LEFT JOIN purchase_items i ON i.workspace_id=p.workspace_id AND i.purchase_id=p.id
    LEFT JOIN offerings o ON o.workspace_id=i.workspace_id AND o.id=i.offering_id
    WHERE p.workspace_id=? AND p.status='completed'`).all(workspace,workspace) as Purchase[]);
  const interactions = grouped(db.prepare(`SELECT customer_id AS customerId,date(occurred_at) AS date,coalesce(channel,kind) AS channel,kind
    FROM customer_interactions WHERE workspace_id=?`).all(workspace) as Interaction[]);
  const marketing = grouped(db.prepare(`SELECT customer_id AS customerId,channel,
    CASE status WHEN 'revoked' THEN 'denied' ELSE status END AS status
    FROM marketing_consents WHERE workspace_id=? AND date(effective_at)<=?`).all(workspace,asOf) as {customerId:string;channel:string;status:Consent}[]);
  const custom = db.prepare(`SELECT id,name,description,rules_json AS rules,revision FROM segments WHERE workspace_id=? AND deleted_at IS NULL ORDER BY name,id`).all(workspace) as CustomRow[];
  const customers = people.map(customer => {
    const rows = (purchases.get(customer.id) ?? []).filter(row => !row.date || row.date <= asOf);
    const touch = (interactions.get(customer.id) ?? []).filter(row => !row.date || row.date <= asOf);
    const orderDates = dates(rows);
    const currencyRows = rows.filter(row => row.currency === settings.currency && row.amount !== null);
    const tags: unknown = JSON.parse(customer.tags);
    const consent: Record<string, Consent> = Object.fromEntries(channels.map(channel => [channel,'unknown']));
    for (const state of marketing.get(customer.id) ?? []) consent[state.channel] = state.status;
    const facts: CustomerFacts = {
      customer, tags:Array.isArray(tags) ? tags.filter(tag => typeof tag === 'string') : [], purchases:rows, interactions:touch,
      firstPurchase:orderDates[0] ?? null, latestPurchase:orderDates.at(-1) ?? null, latestInteraction:dates(touch).at(-1) ?? null,
      completed:new Set(rows.map(row => row.id)).size,
      recentPurchases:new Set(rows.filter(row => row.date && daysSince(asOf,row.date)<settings.rules.frequencyDays).map(row => row.id)).size,
      recentInteractions:touch.filter(row => row.date && daysSince(asOf,row.date)<settings.rules.engagementDays).length,
      spending:currencyRows.length ? currencyRows.reduce((sum,row) => sum+(row.amount ?? 0),0) : null,
      subscription:rows.some(row => row.kind === 'subscription') ? true : rows.length && rows.every(row => row.kind) ? false : null,
      offeringIds:[...new Set(rows.flatMap(row => row.offeringId ? [row.offeringId] : []))], consent,
    };
    return { facts, result:classify(facts,settings,asOf) };
  });
  return { settings,asOf,customers,custom };
}

export function validateDefinition(value: unknown): SegmentDefinition {
  const body = object(value);
  if ((body.mode !== 'and' && body.mode !== 'or') || !Array.isArray(body.conditions) || !body.conditions.length || body.conditions.length > 12) {
    invalid('Choose AND or OR and add one to twelve conditions.');
  }
  const conditions = body.conditions.map((raw): Condition => {
    const row = object(raw);
    const field = string(row.field,'Condition field') as ConditionField;
    if (!Object.hasOwn(conditionFields,field)) invalid('Unknown condition field.');
    const kind = conditionFields[field][1];
    const operator = string(row.operator,'Operator') as Condition['operator'];
    const choices = ['eq','ne','unknown',...(kind==='number' ? ['gt','lt','between'] : kind==='text' ? ['contains'] : [])];
    if (!choices.includes(operator)) invalid('Operator is invalid for the selected field.');
    if (operator==='unknown') return {field,operator};
    if (kind==='number') {
      const value = integer(row.value,'Rule value',0,100000000000);
      return operator==='between' ? {field,operator,value,end:integer(row.end,'Upper bound',value,100000000000)} : {field,operator,value};
    }
    const value = string(row.value,'Rule value');
    if (!value) invalid('Enter a value for each condition.');
    const allowed = {
      type:['individual','business'], lifecycle:Object.keys(calculatedLabels), channel:[...channels],
      email:['granted','denied','unknown'], sms:['granted','denied','unknown'], phone:['granted','denied','unknown'],
      postal:['granted','denied','unknown'], subscription:['yes','no'],
    };
    const options = allowed[field as keyof typeof allowed];
    if (options && !options.some(option=>option===value)) invalid('Choose a valid condition value.');
    return {field,operator,value};
  });
  return {mode:body.mode,conditions};
}

function conditionLabel(condition: Condition) {
  const {field,operator,value,end}=condition;
  return `${conditionFields[field][0]} ${operatorLabels[operator].toLowerCase()}${value===undefined?'':' '+value}${end===undefined?'':' and '+end}`;
}
function testCondition(condition: Condition, facts: CustomerFacts, result: Classification, asOf: string) {
  const {customer} = facts;
  const values = {
    type:customer.type, company:customer.company, location:customer.location, source:customer.source,
    tags:facts.tags.length ? facts.tags : null, lifecycle:result.stage,
    email:facts.consent.email, sms:facts.consent.sms, phone:facts.consent.phone, postal:facts.consent.postal,
    spending:facts.spending, purchases:facts.completed, purchaseDays:facts.latestPurchase ? daysSince(asOf,facts.latestPurchase):null,
    interactionDays:facts.latestInteraction ? daysSince(asOf,facts.latestInteraction):null,
    channel:customer.preferred, offering:facts.offeringIds.length ? facts.offeringIds : null,
    subscription:facts.subscription===null?null:facts.subscription?'yes':'no',
  };
  const actual = values[condition.field] ?? null;
  if (condition.operator==='unknown') return actual===null || actual==='' || (channels.some(channel=>channel===condition.field) && actual==='unknown');
  if (actual===null || actual==='') return false;
  const expected = condition.value;
  if (typeof actual==='number' && typeof expected==='number') {
    if(condition.operator==='gt') return actual>expected;
    if(condition.operator==='lt') return actual<expected;
    if(condition.operator==='between') return actual>=expected && actual<=condition.end!;
    return condition.operator==='ne' ? actual!==expected : actual===expected;
  }
  const matches = (Array.isArray(actual)?actual:[String(actual)]).some(item=>{
    const left=item.toLowerCase(), right=String(expected).toLowerCase();
    return condition.operator==='contains' ? left.includes(right) : left===right;
  });
  return condition.operator==='ne' ? !matches : matches;
}

function member(facts: CustomerFacts,result: Classification,reasons:string[]): SegmentMember {
  const {id,name,reference,type,company}=facts.customer;
  return {id,name,reference,type,company,stage:result.stage,reasons,consent:facts.consent};
}
export function customMembers(snapshot: SegmentationSnapshot, definition: SegmentDefinition) {
  return snapshot.customers.flatMap(({facts,result})=>{
    const matching = definition.conditions.filter(condition=>testCondition(condition,facts,result,snapshot.asOf));
    return (definition.mode==='and' ? matching.length===definition.conditions.length : matching.length>0)
      ? [member(facts,result,matching.map(conditionLabel))] : [];
  });
}
export function storedDefinition(row: CustomRow) {
  try { return validateDefinition(JSON.parse(row.rules)); }
  catch (error) { if (error instanceof ApiError || error instanceof SyntaxError) return undefined; throw error; }
}
const lifecycleObjectives: Partial<Record<CalculatedLifecycle,string[]>> = {
  new:['Onboarding'],active:['Retention'],loyal:['Cross-selling','Upselling'],'at-risk':['Retention'],inactive:['Re-engagement'],prospect:['Lead conversion'],
};
const descriptions = {
  lifecycle: {new:'First completed purchase within the new-customer window.',active:'Recent recorded purchase or enough engagement in the gap before at risk.',
    loyal:'Meets the loyalty purchase minimum and active window.','at-risk':'Purchase inactivity reached the at-risk threshold.',
    inactive:'Purchase inactivity reached the inactive threshold.',prospect:'Explicit lead or prospect with no completed purchase.',
    unclassified:'Available purchase and lead evidence does not support another stage.'},
  behavioral:{'high-value':'Recorded spending in the workspace currency meets the configured threshold.',
    frequent:'Completed purchases meet the frequency minimum within the configured window.',subscription:'A recorded completed purchase links to a subscription offering.',
    consented:'At least one channel has recorded granted consent.',b2b:'Recorded customer type is business.',b2c:'Recorded customer type is individual.'},
};
export function listSegments(snapshot:SegmentationSnapshot):SegmentSummary[] {
  const {rules,currency}=snapshot.settings;
  const criteria:Record<string,string> = {
    new:`One completed purchase within ${rules.newDays} days.`,
    active:`Last purchase within ${rules.activeDays} days, or ${rules.engagementCount} interactions in ${rules.engagementDays} days during the gap before at risk.`,
    loyal:`At least ${rules.loyaltyPurchases} completed purchases and last purchase within ${rules.activeDays} days.`,
    'at-risk':`Last purchase ${rules.riskDays}–${rules.inactiveDays-1} days ago.`,
    inactive:`Last purchase at least ${rules.inactiveDays} days ago.`,
    'high-value':`At least ${rules.highValueMinor} minor units in ${currency}.`,
    frequent:`At least ${rules.frequencyPurchases} completed purchases in ${rules.frequencyDays} days.`,
  };
  const lifecycle = Object.entries(calculatedLabels).map(([key,name]) => ({
    id:'lifecycle-'+key,name,kind:'lifecycle' as const,description:descriptions.lifecycle[key as CalculatedLifecycle],
    criteria:[criteria[key] ?? descriptions.lifecycle[key as CalculatedLifecycle]],
    objectives:lifecycleObjectives[key as CalculatedLifecycle] ?? [],
    count:snapshot.customers.filter(row=>row.result.stage===key).length,
  }));
  const behavioral = Object.entries(behavioralLabels).map(([key,name]) => ({
    id:'behavior-'+key,name,kind:'behavioral' as const,description:descriptions.behavioral[key as Behavior],
    criteria:[criteria[key] ?? descriptions.behavioral[key as Behavior]],
    objectives:key==='high-value'?['Retention','Upselling']:key==='subscription'?['Retention']:[],
    count:snapshot.customers.filter(row=>row.result.behaviors.some(item=>item.key===key)).length,
  }));
  const custom = snapshot.custom.map(row=>{
    const definition=storedDefinition(row);
    return {id:'custom-'+row.id,name:row.name,kind:'custom' as const,
      description:row.description ?? 'Custom segment',
      criteria:definition ? [`Match ${definition.mode==='and'?'all':'any'} conditions.`,...definition.conditions.map(conditionLabel)] : ['Legacy rules format cannot be evaluated.'],
      objectives:[],count:definition?customMembers(snapshot,definition).length:0,definition,revision:row.revision};
  });
  return [...lifecycle,...behavioral,...custom];
}
export function segmentMembers(snapshot: SegmentationSnapshot, segment: SegmentSummary) {
  if (segment.kind==='custom') return segment.definition ? customMembers(snapshot,segment.definition) : [];
  return snapshot.customers.flatMap(({facts,result})=>{
    const reason = result.behaviors.find(item=>'behavior-'+item.key===segment.id)?.reason;
    if ('lifecycle-'+result.stage===segment.id) return [member(facts,result,result.reasons)];
    return reason ? [member(facts,result,[reason])] : [];
  });
}

export function customerSegmentation(snapshot: SegmentationSnapshot, id: string): CustomerSegmentation {
  const selected = snapshot.customers.find(row=>row.facts.customer.id===id);
  if (!selected) throw new ApiError(404,'CUSTOMER_NOT_FOUND','Customer record was not found.');
  const custom = snapshot.custom.flatMap(row=>{
    const definition=storedDefinition(row);
    const match=definition && customMembers({...snapshot,customers:[selected]},definition)[0];
    return match?[{id:'custom-'+row.id,name:row.name,reasons:match.reasons}]:[];
  });
  return {asOf:snapshot.asOf,...selected.result,custom};
}
