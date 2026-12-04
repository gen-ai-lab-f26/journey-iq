export const offeringKinds = ['physical', 'digital', 'service', 'subscription'] as const;
export const billingFrequencies = ['weekly', 'monthly', 'quarterly', 'annually'] as const;
export const offeringStatuses = ['available', 'unavailable', 'discontinued', 'archived'] as const;
export const catalogFields = [
  'code','name','kind','category','description','price','currency','billing','status','inventory',
  'audience','targetType','tags','repeat','interval','complementary','upgrades','ai',
] as const;
export type CatalogField = typeof catalogFields[number];
export type CatalogInput = Record<CatalogField, string>;
export type CatalogRecord = CatalogInput & {
  id: string; revision: number; sampleData: number; createdAt: string; updatedAt: string; priceMinor: number | null;
  purchasable: boolean;
};
export type CatalogList = {
  records: CatalogRecord[]; total: number; available: number; unavailable: number;
  matched: number; page: number; pages: number; categories: string[];
};
export type CatalogDetail = {
  offering: CatalogRecord;
  transactions: { id: string; customerId: string; customer: string; date: string; amount: number; currency: string; quantity: number }[];
};
export function currencyDigits(currency: string) {
  return new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2;
}
