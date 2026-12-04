export const journeyObjectives = ['onboarding', 'retention', 're-engagement', 'cross-selling', 'upselling', 'lead-conversion', 'loyalty', 'subscription-renewal'] as const;
export const journeyTones = ['helpful', 'professional', 'friendly'] as const;
export type JourneyObjective = typeof journeyObjectives[number];
export type JourneyChannel = 'email' | 'sms';
export type JourneyRequest = {
  scenario: 'fictional';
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
  steps: (JourneyStep & { id: string; number: number; validation: 'requires-human-review' })[];
};
