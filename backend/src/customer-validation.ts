import { ApiError } from './http.ts';
import { channels, consentValues, csvFields, type CustomerInput } from '../../shared/customers.ts';
import { lifecycleLabels } from '../../shared/workspace.ts';

export function invalid(message: string): never {
  throw new ApiError(400, 'INVALID_CUSTOMER_INPUT', message);
}

export function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalid('Expected an object.');
  return value as Record<string, unknown>;
}

export function string(value: unknown, label: string, max = 200) {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string' || value.length > max || value.includes('\0')) invalid(`${label} must be text up to ${max} characters.`);
  return value.trim();
}

export function choice(value: string, options: readonly string[], label: string) {
  if (!options.includes(value)) invalid(`Invalid ${label}.`);
  return value;
}

export function dateValue(value: unknown) {
  const date = string(value, 'Date', 10);
  const parsed = new Date(date + 'T00:00:00.000Z');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(+parsed) || parsed.toISOString().slice(0, 10) !== date) invalid('Enter a valid date (YYYY-MM-DD).');
  return date;
}

export function integer(value: unknown, label: string, min: number, max: number) {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < min || value > max) invalid(`Invalid ${label}.`);
  return value;
}

export function customerInput(value: unknown): CustomerInput {
  const body = object(value);
  const result = Object.fromEntries(csvFields.map(key => [key, string(body[key], key, ['notes','preferences','tags'].includes(key) ? 4000 : 250)])) as CustomerInput;
  if (!result.reference) invalid('Customer reference is required.');
  if (!result.firstName && !result.lastName && !result.company) invalid('Enter a name or company.');
  if (result.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result.email)) invalid('Enter a valid email address.');
  result.email = result.email.toLowerCase();
  if (result.website) {
    const website = /^[a-z][a-z\d+.-]*:/i.test(result.website) ? result.website : 'https://' + result.website;
    try {
      const url = new URL(website);
      if (!['http:', 'https:'].includes(url.protocol) || !url.hostname.includes('.') || url.username || url.password) invalid('Enter a valid website.');
    } catch {
      invalid('Enter a valid website.');
    }
    result.website = website;
  }
  result.type = choice(result.type || 'individual', ['individual', 'business'], 'customer type');
  choice(result.lifecycle, ['', ...Object.keys(lifecycleLabels).filter(key => key !== 'unknown')], 'lifecycle');
  result.leadStatus = choice(result.leadStatus.toLowerCase(), ['', 'lead', 'prospect'], 'lead status');
  choice(result.preferredChannel, ['', ...channels], 'preferred channel');
  for (const key of ['emailConsent', 'smsConsent', 'phoneConsent', 'postalConsent'] as const) {
    result[key] = choice(result[key] || 'unknown', consentValues, key);
  }
  return result;
}
