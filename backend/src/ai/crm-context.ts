import { createHash } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type { AudienceIntelligence, JourneyChannel, JourneyRequest, JourneyTarget } from '../../../shared/journeys.ts';
import { ApiError } from '../http.ts';
import { journeyContext } from '../journey-context.ts';
import { workspacePreferences } from '../workspace-preferences.ts';
import { offeringEligibility } from '../offering-eligibility.ts';
import { customerSegmentation, listSegments, segmentMembers, segmentationSnapshot } from '../segmentation.ts';

const approvedCustomers = new Set(['ai-sample-new','ai-sample-returning']);
const safeOffers = new Map([
  ['ai-sample-guide',{alias:'guide',kind:'digital guide'}],
  ['ai-sample-session',{alias:'session',kind:'planning service'}],
]);
const channels: JourneyChannel[]=['email','sms'];
const countBand=(count:number)=>count===0?'none':count===1?'one':'multiple';
const recency=(date:string|null, asOf:string)=>{
  if(!date || !Number.isFinite(Date.parse(date))) return 'unknown';
  const days=(Date.parse(asOf)-Date.parse(date))/86400000;
  return days<30?'within 30 days':days<90?'30 to 89 days':'90 days or more';
};

export function audienceContext(db:DatabaseSync,workspace:string,target:JourneyTarget) {
  const snapshot=segmentationSnapshot(db,workspace);
  const selectedSegment=target.type==='segment' ? listSegments(snapshot).find(segment=>segment.id===target.id) : undefined;
  const selectedCustomer=target.type==='customer' ? snapshot.customers.find(row=>row.facts.customer.id===target.id) : undefined;
  if(!selectedSegment&&!selectedCustomer) throw new ApiError(404,'AI_AUDIENCE_NOT_FOUND','The selected audience is unavailable.');
  const membership=selectedSegment ? segmentMembers(snapshot,selectedSegment) : [];
  const memberIds=new Set(selectedSegment ? membership.map(row=>row.id) : [target.id]);
  const members=snapshot.customers.filter(row=>memberIds.has(row.facts.customer.id));
  const demoRows=new Set(db.prepare('SELECT id FROM customers WHERE workspace_id=? AND sample_data=1 AND deleted_at IS NULL')
    .all(workspace).map(row=>String(row.id)));
  const approved=members.length>0 && members.every(({facts})=>approvedCustomers.has(facts.customer.id) && demoRows.has(facts.customer.id));
  const context=journeyContext(db,workspace,target.type==='customer'?{customerId:target.id}:{segmentId:target.id},snapshot.asOf);
  const workspacePolicy=workspacePreferences(db,workspace);
  const available=channels.filter(channel=>workspacePolicy.channels.includes(channel) && members.length &&
    members.every(member=>member.facts.consent[channel]==='granted'));
  const minimumGap=workspacePolicy.minimumGap;
  const stages=[...new Set(members.map(member=>member.result.stage))];
  const purchases=members.reduce((sum,member)=>sum+member.facts.completed,0);
  const interactions=members.reduce((sum,member)=>sum+member.facts.interactions.length,0);
  const preferences=[...new Set(members.flatMap(({facts})=>channels.filter(channel=>facts.customer.preferred===channel)))];
  const reasons=selectedCustomer ? customerSegmentation(snapshot,target.id).reasons : [...new Set(membership.flatMap(member=>member.reasons))];
  const approvedOfferRows=new Set(db.prepare('SELECT id FROM offerings WHERE workspace_id=? AND sample_data=1').all(workspace).map(row=>String(row.id)));
  const offers=context.eligibleOfferings.filter(offer=>approvedOfferRows.has(offer.id) && safeOffers.has(offer.id));
  const summary:AudienceIntelligence={
    approved,name:selectedCustomer?.facts.customer.name ?? selectedSegment?.name ?? 'Selected audience',
    size:members.length,membershipKey:createHash('sha256').update(JSON.stringify([...memberIds].sort())).digest('hex'),permittedChannels:available,stages,
    purchaseHistory:`${purchases} recorded purchases`,interactions:`${interactions} recorded interactions`,
    preferences,reasons:reasons.slice(0,6),offers:context.eligibleOfferings.map(({id,name})=>({id,name})),
    generationOffers:approved?offers.map(({id,name})=>({id,name})):[],missing:context.missing,minimumGap,
  };
  const firstName=selectedCustomer ? db.prepare('SELECT first_name FROM customers WHERE workspace_id=? AND id=?')
    .get(workspace,target.id)?.first_name : undefined;
  return { summary, firstName:typeof firstName==='string' ? firstName : undefined, offers, members, snapshot };
}

export function prepareCrmContext(db:DatabaseSync,workspace:string,request:JourneyRequest) {
  if(!request.audience) throw new ApiError(422,'AI_AUDIENCE_REQUIRED','Select an approved fictional customer or segment.');
  const { summary, firstName, offers, members, snapshot }=audienceContext(db,workspace,request.audience);
  if(!summary.approved) throw new ApiError(422,'AI_PRIVACY_BLOCKED','This audience is not approved for Gemini. Choose an AI sample customer or segment.');
  if(!summary.permittedChannels.includes(request.channel)) throw new ApiError(422,'AI_NO_CONSENT','The selected channel requires granted consent for every member.');
  const minimumGap=Math.max(request.frequency??summary.minimumGap,summary.minimumGap);
  if(minimumGap>=request.duration) throw new ApiError(422,'AI_FREQUENCY','Increase the duration so at least two messages fit the communication interval.');
  if(!offers.length && ['cross-selling','upselling','subscription-renewal'].includes(request.objective)) {
    throw new ApiError(422,'AI_NO_OFFERINGS','No approved offerings are eligible for this objective and audience.');
  }
  const known=new Map(offers.map(offer=>[offer.id,safeOffers.get(offer.id)!]));
  const aliases=(ids:string[])=>ids.flatMap(id=>known.has(id)?[known.get(id)!.alias]:[]);
  const relationships=members.map(({facts})=>offeringEligibility(db,workspace,facts.customer.id,snapshot.asOf).purchaseRecommendations
    .map(row=>({complementary:aliases(row.complementary),upgrades:aliases(row.upgrades)})));
  const eligible=new Set([...known.values()].map(offer=>offer.alias));
  const offeringLabels=Object.fromEntries(offers.map(offer=>[known.get(offer.id)!.alias,offer.name]));
  return {
    summary, firstName, offeringLabels, eligible, minimumGap,
    input:{
      request:{scenario:request.scenario,objective:request.objective,channel:request.channel,duration:request.duration,tone:request.tone,
        instruction:request.instruction,stepRegeneration:request.regenerate ? true:undefined},
      audience:{type:request.audience.type,stages:summary.stages,preferences:summary.preferences,
        histories:members.map(({facts,result})=>({ purchases:countBand(facts.completed), interactions:countBand(facts.interactions.length),
          lastPurchase:recency(facts.latestPurchase,snapshot.asOf), behaviors:result.behaviors.map(behavior=>behavior.key),
          subscribed:facts.subscription })),
        consent:{[request.channel]:'granted'}},
      business:{description:'Fictional sample with a small mixed catalog.'},
      offerings:[...known.values()],
      relationships,
      missing:summary.missing.filter(item=>item.startsWith('No dated') || item.startsWith('Some members')),
      minimumGap,
    },
  };
}
