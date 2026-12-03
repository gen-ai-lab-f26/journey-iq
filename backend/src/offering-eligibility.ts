import type { DatabaseSync } from 'node:sqlite';
import { catalogRecords } from './catalog-store.ts';
import { findCustomer } from './customer-store.ts';

export function offeringEligibility(db: DatabaseSync, workspace: string, customerId: string, asOf: string) {
  const customer = findCustomer(db,workspace,customerId);
  const purchaseRows = db.prepare(`SELECT offering_id AS id,max(purchased) AS last FROM (
    SELECT offering_id, date(date) AS purchased FROM customer_transactions
      WHERE workspace_id=? AND customer_id=? AND offering_id IS NOT NULL
    UNION ALL SELECT i.offering_id,date(p.purchased_at) FROM purchases p JOIN purchase_items i
      ON i.workspace_id=p.workspace_id AND i.purchase_id=p.id
      WHERE p.workspace_id=? AND p.customer_id=? AND p.status='completed'
  ) GROUP BY offering_id`).all(workspace,customerId,workspace,customerId);
  const purchases = new Map(purchaseRows.map(row => [row.id, row.last as string | null]));
  const items = catalogRecords(db,workspace);
  const evaluations = items.map(item => {
    const reasons: string[] = [];
    const notes: string[] = [];
    if (item.status !== 'available') reasons.push(`Offering is ${item.status}.`);
    if (item.kind === 'physical' && item.inventory === '0') reasons.push('Physical product is out of stock.');
    if (item.kind === 'physical' && !item.inventory) notes.push('Inventory is untracked.');
    if (item.ai !== 'yes') reasons.push('AI recommendations are disabled.');
    if (item.targetType && item.targetType !== customer.type) reasons.push('Offering targets a different customer type.');
    if (purchases.has(item.id)) {
      const latest = purchases.get(item.id);
      if (item.repeat !== 'yes') reasons.push('Previously purchased and repeat purchases are disabled.');
      if (item.repeat === 'yes' && item.interval) {
        if (!latest) reasons.push('A purchase date is required to verify the repeat interval.');
        else {
          const elapsed = (Date.parse(asOf) - Date.parse(latest)) / 86400000;
          if (elapsed < Number(item.interval)) reasons.push(`Repeat interval of ${item.interval} days has not elapsed.`);
        }
      }
    } else notes.push('No purchase of this offering is recorded.');
    return { item, reasons, notes };
  });
  const eligibleIds = new Set(evaluations.filter(entry => !entry.reasons.length).map(entry => entry.item.id));
  const availableLinks = db.prepare(`SELECT offering_id AS source,related_id AS target,kind FROM offering_relationships WHERE workspace_id=?`).all(workspace);
  const related = (id: string, kind: string) => availableLinks.filter(link => link.source === id && link.kind === kind && eligibleIds.has(String(link.target)))
    .map(link => String(link.target));
  return {
    asOf,
    eligible: evaluations.filter(entry => !entry.reasons.length).map(({ item, notes }) => ({
      id: item.id, code: item.code, name: item.name, notes,
      complementary: related(item.id,'complementary'), upgrades: related(item.id,'upgrade'),
    })),
    excluded: evaluations.filter(entry => entry.reasons.length).map(({ item, reasons }) => ({ id: item.id, name: item.name, reasons })),
    purchaseRecommendations: items.filter(item => purchases.has(item.id)).map(item => ({
      purchasedOfferingId: item.id,
      complementary: related(item.id, 'complementary'),
      upgrades: related(item.id, 'upgrade'),
    })).filter(item => item.complementary.length || item.upgrades.length),
    historyNotice: 'Evaluation uses recorded purchases only. Missing records cannot establish purchase history.',
  };
}
