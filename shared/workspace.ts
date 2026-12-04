import type { Behavior, CalculatedLifecycle } from './segments.ts';

export const lifecycleLabels = {
  new: 'New', active: 'Active', loyal: 'Loyal', 'at-risk': 'At risk',
  inactive: 'Inactive', 'high-value': 'High value', unknown: 'Unassigned',
} as const;
export type Lifecycle = keyof typeof lifecycleLabels;
export type Customer = {
  id: string; reference: string; name: string | null; company: string | null;
  lifecycle: Lifecycle; createdAt: string; emailConsent: string;
};
export type Offering = {
  id: string; code: string; name: string; kind: string; category: string | null;
  price: number | null; currency: string; available: number; inventory: number | null;
};
export const workspaceSections = ['overview', 'analytics', 'settings', 'segments', 'journeys', 'campaigns', 'offerings'] as const;
export type WorkspaceSection = typeof workspaceSections[number];

export type WorkspaceView = {
  workspace: { name: string; fictional: number; teamMode: number; currency: string; timezone: string; industry: string | null; tone: string | null } | null;
  customers: Customer[];
  offerings: Offering[];
  segments: { id: string; name: string }[];
  campaigns: { id: string; name: string; status: string }[];
  activity: { id: string; label: string; time: string }[];
  growth: { month: string; customers: number }[];
  revenue: { currency: string; minor: number }[];
  journeys: number;
  catalog?:{total:number;available:number};
  lifecycle: { stage: CalculatedLifecycle; count: number }[];
  behaviors: Partial<Record<Behavior, number>>;
};

export type WorkspacePreferences = {
  revision:number; name:string; industry:string; businessType:string; description:string;
  tone:typeof import('./journeys.ts').journeyTones[number];
  currency:string; timezone:string;
  channels:import('./journeys.ts').JourneyChannel[];
  minimumGap:number; defaultDuration:number; exportFormat:'csv'|'json';
};
export type AnalyticsReport = {
  growth:WorkspaceView['growth'];
  revenue:{month:string;currency:string;minor:number;transactions:number}[];
  averages:{currency:string;minor:number;transactions:number}[];
  sources:{label:string;count:number}[];
  types:{label:string;count:number}[];
  offerings:{label:string;count:number}[];
  journeys:{label:string;count:number}[];
  campaignStatuses:{label:string;count:number}[];
  purchasers:number;
  transactions:number;
  usage:{requests:number;completed:number;input:number|null;output:number|null;thinking:number|null;cached:number|null;retries:number};
};
