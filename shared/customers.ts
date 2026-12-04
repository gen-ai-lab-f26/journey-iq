export const channels = ['email', 'sms', 'phone', 'postal'] as const;
export const consentValues = ['unknown', 'granted', 'denied'] as const;
export const interactionChannels = ['email', 'sms', 'phone', 'postal', 'meeting', 'support', 'other'] as const;
export const csvFields = [
  'reference', 'firstName', 'lastName', 'email', 'phone', 'company', 'jobTitle', 'website', 'type', 'location',
  'source', 'lifecycle', 'leadStatus', 'tags', 'preferredChannel', 'emailConsent', 'smsConsent', 'phoneConsent', 'postalConsent', 'preferences', 'notes',
] as const;
export type CustomerInput = Record<typeof csvFields[number], string>;
export type CustomerRecord = CustomerInput & { id: string; revision: number; sampleData: number; createdAt: string; updatedAt: string; name: string };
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
export type ImportRow = { row: number; reference: string; name: string; error?: string; missing?: boolean; duplicate?: boolean };

export const importFields = [...csvFields, 'fullName'] as const;
export type ImportField = typeof importFields[number];
export type ImportMapping = (ImportField | null)[];
export type ImportColumn = { header: string; examples: string[] };
export type ImportInspection<Field = ImportField> = { columns: ImportColumn[]; suggested: (Field | null)[]; total: number };
export type ImportPreview = { rows: ImportRow[]; total: number; valid: number; invalid: number; duplicates: number; missing: number; unmapped: number };
export type ImportSummary = { imported: number; skipped: number; duplicates: number; invalid: number; failed: number };
