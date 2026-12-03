export const channels = ['email', 'sms', 'phone', 'postal'] as const;
export const consentValues = ['unknown', 'granted', 'denied'] as const;
export const interactionChannels = ['email', 'sms', 'phone', 'postal', 'meeting', 'support', 'other'] as const;
export const csvFields = [
  'reference', 'firstName', 'lastName', 'email', 'phone', 'company', 'jobTitle', 'type', 'location',
  'source', 'lifecycle', 'tags', 'preferredChannel', 'emailConsent', 'smsConsent', 'phoneConsent', 'postalConsent', 'preferences', 'notes',
] as const;
export type CustomerInput = Record<typeof csvFields[number], string>;
export type CustomerRecord = CustomerInput & { id: string; createdAt: string; updatedAt: string; name: string };
export type HistoryRow = { id: string; date: string; description: string; notes: string | null };
export type CustomerProfileData = {
  customer: CustomerRecord;
  transactions: (HistoryRow & { transactionId: string; quantity: number; amount: number; currency: string; offering: string | null })[];
  interactions: (HistoryRow & { channel: string })[];
  notes: HistoryRow[];
  journeys: { id: string; objective: string }[];
  campaigns: { id: string; name: string }[];
  activity: { id: string; description: string; date: string }[];
};
export type CustomerList = { records: CustomerRecord[]; total: number; matched: number; page: number; pages: number; sources: string[]; granted: number };
export type ImportRow = { row: number; reference: string; name: string; error?: string; duplicate?: boolean };
