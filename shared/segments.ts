export const calculatedLabels = {
  new: 'New', active: 'Active', loyal: 'Loyal', 'at-risk': 'At risk',
  inactive: 'Inactive', prospect: 'Prospect', unclassified: 'Unclassified',
} as const;
export type CalculatedLifecycle = keyof typeof calculatedLabels;
export const behavioralLabels = {
  'high-value': 'High value', frequent: 'Frequent purchasers', subscription: 'Subscription customers',
  consented: 'Marketing-consented customers', b2b: 'B2B customers', b2c: 'B2C customers',
} as const;
export type Behavior = keyof typeof behavioralLabels;

export const defaultRules = {
  newDays: 30, activeDays: 59, riskDays: 60, inactiveDays: 120, loyaltyPurchases: 3,
  highValueMinor: 50000, frequencyDays: 90, frequencyPurchases: 3, engagementDays: 30, engagementCount: 2,
};
export type SegmentRules = typeof defaultRules;
export type SegmentationSettings = { currency: string; timezone: string; revision: number; rules: SegmentRules };

export const conditionFields = {
  type: ['Customer type', 'choice'],
  company: ['Company', 'text'],
  location: ['Location', 'text'],
  source: ['Acquisition source', 'text'],
  tags: ['Customer tags', 'text'],
  lifecycle: ['Calculated lifecycle', 'choice'],
  email: ['Email consent', 'choice'],
  sms: ['SMS consent', 'choice'],
  phone: ['Phone consent', 'choice'],
  postal: ['Postal consent', 'choice'],
  spending: ['Recorded spending (minor units)', 'number'],
  purchases: ['Completed purchases', 'number'],
  purchaseDays: ['Days since last purchase', 'number'],
  interactionDays: ['Days since last interaction', 'number'],
  channel: ['Preferred channel', 'choice'],
  offering: ['Purchased offering ID', 'choice'],
  subscription: ['Recorded subscription purchase', 'choice'],
} as const;
export type ConditionField = keyof typeof conditionFields;
export const operatorLabels = {
  eq: 'Equals', ne: 'Does not equal', contains: 'Contains', gt: 'Greater than',
  lt: 'Less than', between: 'Between (inclusive)', unknown: 'Is unknown',
} as const;
export type Operator = keyof typeof operatorLabels;
export type Condition = { field: ConditionField; operator: Operator; value?: string | number; end?: number };
export type SegmentDefinition = { mode: 'and' | 'or'; conditions: Condition[] };
export type CustomSegmentInput = { name: string; description: string; definition: SegmentDefinition };
export type Consent = 'granted' | 'denied' | 'unknown';
export type CustomerSegmentation = {
  asOf: string;
  stage: CalculatedLifecycle;
  reasons: string[];
  behaviors: { key: Behavior; reason: string }[];
  custom: { id: string; name: string; reasons: string[] }[];
  opportunities: string[];
};
export type SegmentSummary = {
  id: string;
  name: string;
  kind: 'lifecycle' | 'behavioral' | 'custom';
  description: string;
  criteria: string[];
  objectives: string[];
  count: number;
  definition?: SegmentDefinition;
  revision?: number;
};
export type SegmentMember = {
  id: string; name: string; reference: string; type: string; company: string | null;
  stage: CalculatedLifecycle; reasons: string[]; consent: Record<string, Consent>;
};
export type SegmentDetail = { segment: SegmentSummary; asOf: string; members: SegmentMember[] };
