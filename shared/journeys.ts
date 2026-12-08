export const journeyObjectives = ['onboarding', 'retention', 're-engagement', 'cross-selling', 'upselling', 'lead-conversion', 'loyalty', 'subscription-renewal'] as const;
export const offeringObjectives: readonly JourneyObjective[] = ['cross-selling', 'upselling', 'subscription-renewal'];
export const journeyTones = ['helpful', 'professional', 'friendly'] as const;
export type JourneyObjective = typeof journeyObjectives[number];
export type JourneyChannel = 'email' | 'sms';
export const journeyInstructions = ['focus-on-education','invite-feedback','focus-on-renewal'] as const;
export type JourneyTarget = { type: 'customer' | 'segment'; id: string };
export type JourneyRequest = {
  scenario: 'fictional';
  audience?: JourneyTarget;
  frequency?: number;
  instruction?: typeof journeyInstructions[number];
  regenerate?: { draftId: string; stepId: string; revision: number };
  objective: JourneyObjective;
  channel: JourneyChannel;
  duration: number;
  tone: typeof journeyTones[number];
};

export type JourneyStep = {
  title: string;
  day: number;
  channel: JourneyChannel;
  actionObjective: string;
  subject: string;
  message: string;
  offeringIds: string[];
  reasoning: string;
  followUp: string;
};

export type JourneyContent = {
  title: string;
  objective: JourneyObjective;
  audienceSummary: string;
  insights: string[];
  strategy: string;
  nextAction: string;
  steps: JourneyStep[];
  assumptions: string[];
  missingInformation: string[];
  warnings: string[];
};

export type JourneyDraft = Omit<JourneyContent, 'steps'> & {
  id: string;
  provider: 'gemini' | 'mock';
  scenario: 'fictional';
  status: 'draft';
  humanReview: string;
  configuration?: Omit<JourneyRequest,'regenerate'>;
  revision?: number;
  audienceName?: string;
  firstName?: string;
  offeringLabels?: Record<string,string>;
  steps: (JourneyStep & { id: string; number: number; validation: 'requires-human-review' })[];
};

export type AudienceIntelligence = {
  approved: boolean;
  name: string;
  size: number;
  membershipKey: string;
  consentedChannels: JourneyChannel[];
  permittedChannels: JourneyChannel[];
  stages: string[];
  purchaseHistory: string;
  interactions: string;
  preferences: string[];
  reasons: string[];
  offers: { id:string; name:string }[];
  generationOffers: { id:string; name:string }[];
  missing: string[];
  minimumGap: number;
};

export const journeyProgressMime = 'application/x-ndjson';

export type JourneyProgress =
  | { stage: 'provider' | 'validation' }
  | { result: import('./api.ts').ApiResponse<JourneyDraft> };
