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
  lifecycle: { stage: CalculatedLifecycle; count: number }[];
  behaviors: Partial<Record<Behavior, number>>;
};
