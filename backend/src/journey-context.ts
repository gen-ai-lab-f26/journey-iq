import type { DatabaseSync } from 'node:sqlite';
import { offeringEligibility } from './offering-eligibility.ts';
import { ApiError } from './http.ts';
import { customerSegmentation, listSegments, segmentMembers, segmentationSnapshot } from './segmentation.ts';

export function journeyContext(db: DatabaseSync, workspace: string,
  target: { customerId: string } | { segmentId: string }, asOf?: string) {
  const snapshot = segmentationSnapshot(db,workspace,asOf);
  const business = db.prepare(`SELECT industry,business_type AS type,brand_tone AS tone FROM workspace_settings WHERE workspace_id=?`).get(workspace) ?? {};
  const settings = { ...business, ...snapshot.settings };
  if ('customerId' in target) {
    const { custom, ...classification } = customerSegmentation(snapshot,target.customerId);
    const facts = snapshot.customers.find(row=>row.facts.customer.id===target.customerId)!.facts;
    return { target, asOf:snapshot.asOf, settings, classification, matchedCustomSegmentIds:custom.map(item=>item.id), consent:facts.consent,
      purchases:facts.purchases.map(({date,offeringId,currency,amount})=>({date,offeringId,currency,amount})),
      interactions:facts.interactions.map(({date,channel,kind})=>({date,channel,kind})),
      eligibleOfferings:offeringEligibility(db,workspace,target.customerId,snapshot.asOf).eligible,
      missing:[!facts.latestPurchase?'No dated purchase recorded.':'',!facts.latestInteraction?'No dated interaction recorded.':'',
        ...Object.entries(facts.consent).filter(([,status])=>status==='unknown').map(([channel])=>`Consent for ${channel} is unknown.`)].filter(Boolean),
    };
  }
  const segment = listSegments(snapshot).find(item=>item.id===target.segmentId);
  if(!segment) throw new ApiError(404,'SEGMENT_NOT_FOUND','Segment was not found.');
  const members = segmentMembers(snapshot,segment);
  const factsById=new Map(snapshot.customers.map(row=>[row.facts.customer.id,row.facts]));
  const facts=members.map(member=>factsById.get(member.id)!);
  const byStage: Record<string,number> = {};
  const consent: Record<string,Record<string,number>> = {};
  const offered = new Map<string,{id:string; name:string; members:number}>();
  const purchaseCounts:Record<string,number>={};
  const interactions:Record<string,number>={};
  for (let i=0; i<members.length; i++) {
    const member=members[i], customer=facts[i];
    byStage[member.stage]=(byStage[member.stage]??0)+1;
    for(const [channel,status] of Object.entries(member.consent)) {
      const counts = consent[channel] ??= {};
      counts[status]=(counts[status]??0)+1;
    }
    for (const id of customer.offeringIds) purchaseCounts[id]=(purchaseCounts[id]??0)+1;
    for (const interaction of customer.interactions) interactions[interaction.channel]=(interactions[interaction.channel]??0)+1;
    for(const offer of offeringEligibility(db,workspace,member.id,snapshot.asOf).eligible) {
      const entry=offered.get(offer.id);
      if(entry) entry.members++; else offered.set(offer.id,{id:offer.id,name:offer.name,members:1});
    }
  }
  const missing=[!members.length?'No customers match this segment.':'',
    facts.some(item=>!item.latestPurchase)?'Some members have no dated purchases recorded.':'',
    facts.some(item=>!item.latestInteraction)?'Some members have no dated interactions recorded.':'',
    Object.values(consent).some(item=>item.unknown)?'Some channel consent is unknown.':''].filter(Boolean);
  return {target,asOf:snapshot.asOf,settings,segment:{kind:segment.kind,criteria:segment.definition ? segment.definition.conditions.map(rule=>({field:rule.field,operator:rule.operator})) : segment.criteria,objectives:segment.objectives},
    count:members.length,lifecycle:byStage,consent,purchasedOfferingCounts:purchaseCounts,interactions,
    eligibleOfferings:[...offered.values()].filter(offer=>offer.members===members.length),missing};
}
