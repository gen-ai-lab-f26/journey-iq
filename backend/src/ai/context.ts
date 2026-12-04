import { openDatabase } from '../../../database/connection.ts';
import { seedFictionalWorkspace } from '../../../database/seed.ts';
import type { JourneyRequest } from '../../../shared/journeys.ts';
import { ApiError } from '../http.ts';
import { offeringEligibility } from '../offering-eligibility.ts';
import { journeyContext } from '../journey-context.ts';

export function prepareFictionalContext(request: JourneyRequest) {
  // This short-lived fixture is built exclusively from versioned fictional data.
  // The Team Workspace connection is deliberately absent from the provider boundary.
  const fixture = openDatabase(':memory:');
  try {
    seedFictionalWorkspace(fixture);
    const workspace = 'fictional-demo';
    const target = { customerId: 'c2' };
    fixture.prepare("UPDATE customers SET created_at='2026-01-01' WHERE workspace_id=?").run(workspace);
    fixture.prepare("UPDATE marketing_consents SET effective_at='2026-01-01' WHERE workspace_id=?").run(workspace);
    if (request.channel === 'sms') {
      fixture.prepare("UPDATE marketing_consents SET status='granted' WHERE workspace_id=? AND customer_id=? AND channel='sms'").run(workspace, target.customerId);
    }
    const date = '2026-12-03';
    const context = journeyContext(fixture, workspace, target, date);
    if (!('classification' in context) || !context.classification) throw new ApiError(422, 'AI_CONTEXT_MISSING', 'The fictional audience is incomplete.');
    const eligibility = offeringEligibility(fixture, workspace, target.customerId, date);
    const eligible = new Set(eligibility.eligible.map(item => item.id));
    if (context.consent[request.channel] !== 'granted') throw new ApiError(422, 'AI_NO_CONSENT', 'The scenario has no verified consent for this channel.');
    if (!eligible.size && ['cross-selling', 'upselling', 'subscription-renewal'].includes(request.objective)) {
      throw new ApiError(422, 'AI_NO_OFFERINGS', 'No eligible offerings support the requested objective.');
    }
    const purchaseDates = context.purchases.flatMap(purchase => purchase.date ? [Date.parse(purchase.date)] : []).filter(Number.isFinite);
    return {
      eligible, minimumGap: 3,
      input: {
        request,
        audience: {
          lifecycle: context.classification.stage,
          behavior: context.classification.behaviors,
          reasons: context.classification.reasons,
          recordedPurchases: context.purchases.length,
          lastPurchaseDaysAgo: purchaseDates.length
            ? Math.floor((Date.parse(date) - Math.max(...purchaseDates)) / 86400000)
            : null,
          interactionTypes: [...new Set(context.interactions.map(interaction => interaction.kind))],
          consent: { [request.channel]: 'granted' },
        },
        business: { description: 'A fictional business with a mixed offering catalog.' },
        offerings: eligibility.eligible.map(({ id, name, complementary, upgrades }) => ({ id, name, complementary, upgrades })),
        purchaseRecommendations: eligibility.purchaseRecommendations,
        missing: context.missing,
        minimumGap: 3,
      },
    };
  } finally { fixture.close(); }
}
