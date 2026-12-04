import type { JourneyDraft } from './journeys.ts';
export const reviewChecks = ['Audience accuracy','Offering eligibility','Marketing consent','Message accuracy','Factual claims','Brand appropriateness','Communication timing'] as const;
export const campaignStatuses = ['draft','in_review','approved','exported','archived'] as const;
export type Campaign = {
  id:string;
  name:string;
  revision:number;
  status:typeof campaignStatuses[number];
  approvedBy:string|null;
  approvedAt:string|null;
  exportedAt:string|null;
  plan:JourneyDraft;
  validation:{ ok:boolean; message:string };
};
