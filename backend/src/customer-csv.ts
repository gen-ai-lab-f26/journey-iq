import { csvFields, importFields, type ImportField, type ImportMapping } from '../../shared/customers.ts';
import { invalid } from './customer-validation.ts';

type CsvRow = { row: number; fields: string[]; error?: string };

function detectDelimiter(input: string) {
  const candidates = [',', ';', '\t'];
  const counts = [0, 0, 0];
  let quoted = false;
  let content = false;
  for (const char of input) {
    if (char === '"') quoted = !quoted;
    if (quoted) continue;
    if ((char === '\n' || char === '\r') && content) break;
    if (char.trim()) content = true;
    const index = candidates.indexOf(char);
    if (index >= 0) counts[index]++;
  }
  return candidates[counts.indexOf(Math.max(...counts))];
}

export function readCustomerCsv(source: string) {
  const rows: CsvRow[] = [];
  let fields: string[] = [];
  let cell = '';
  let state: 'plain' | 'quoted' | 'closed' = 'plain';
  let error: string | undefined;
  let line = 1;
  let start = 1;
  function endCell() {
    fields.push(cell);
    cell = '';
    state = 'plain';
    if (fields.length > 500) invalid('CSV supports up to 500 columns.');
  }
  function endRow() {
    endCell();
    if (error || fields.length > 1 || fields[0].trim()) rows.push({ row: start, fields, error });
    fields = [];
    error = undefined;
    if (rows.length > 1001) invalid('CSV supports up to 1,000 records.');
  }
  const input = source.replace(/^\uFEFF/, '');
  const delimiter = detectDelimiter(input);
  for (let i = 0; i < input.length; i++) {
    const char = input[i];
    const newline = char === '\r' || char === '\n';
    if (newline) {
      const sequence = char === '\r' && input[i + 1] === '\n' ? input.slice(i, ++i + 1) : char;
      if (state === 'quoted' && !error) cell += sequence;
      else { endRow(); start = line + 1; }
      line++;
    } else if (error) continue;
    else if (state === 'quoted') {
      if (char === '"' && input[i + 1] === '"') { cell += '"'; i++; }
      else if (char === '"') state = 'closed';
      else cell += char;
    } else if (char === delimiter) endCell();
    else if (char === '"' && state === 'plain' && !cell) state = 'quoted';
    else if (state === 'closed' || char === '"') error = 'Malformed CSV quoting.';
    else cell += char;
  }
  if (state === 'quoted') error = 'Unclosed CSV quote.';
  endRow();
  const header = rows.shift();
  if (!header || header.error || !header.fields.some(field => field.trim())) invalid('CSV needs a readable header row.');
  if (!rows.length) invalid('CSV contains no customer records.');
  const headers = header.fields.map(field => field.trim());
  for (const row of rows) {
    if (!row.error && row.fields.length !== headers.length) row.error = 'Column count does not match the header.';
  }
  return { headers, rows };
}

const aliases: Partial<Record<ImportField, string[]>> = {
  reference: ['customer reference', 'customer id', 'external id', 'record id', 'contact id', 'id'],
  firstName: ['given name', 'forename', 'first'], lastName: ['surname', 'family name', 'last'],
  fullName: ['name', 'contact name', 'customer name', 'display name'],
  email: ['email address', 'primary email', 'work email', 'e-mail'],
  phone: ['phone number', 'mobile', 'mobile phone', 'telephone', 'work phone', 'business phone'],
  company: ['company name', 'account', 'account name', 'organization', 'organisation', 'business name'],
  jobTitle: ['title', 'position', 'designation'],
  website: ['web site', 'website url', 'company website', 'url'],
  location: ['city', 'mailing city', 'billing city', 'address', 'region'],
  type: ['customer type', 'contact type', 'account type'],
  lifecycle: ['lifecycle stage', 'customer stage'], leadStatus: ['lead status', 'prospect status'],
  source: ['lead source', 'acquisition source', 'original source', 'contact source'],
  tags: ['tag', 'labels'], notes: ['description', 'comments'],
  preferences: ['customer preferences', 'contact preferences'],
  emailConsent: ['marketing consent', 'email marketing consent', 'email opt in', 'marketing opt in', 'accepts marketing'],
};
const normalize = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, '');
export function suggestMapping(headers: string[]): ImportMapping {
  const mapping: ImportMapping = headers.map(() => null);
  for (const key of importFields) {
    const exact = headers.findIndex((header, index) => !mapping[index] && normalize(header) === normalize(key));
    const found = exact >= 0 ? exact : headers.findIndex((header, index) =>
      !mapping[index] && aliases[key]?.some(alias => normalize(alias) === normalize(header)));
    if (found >= 0) mapping[found] = key;
  }
  return mapping;
}

export function validateMapping(value: unknown, headers: string[]): ImportMapping {
  if (value === undefined) return suggestMapping(headers);
  if (!Array.isArray(value) || value.length !== headers.length) invalid('Map each source column or mark it skipped.');
  const used = new Set<ImportField>();
  return value.map(field => {
    if (field === null) return null;
    if (!importFields.some(key => key === field) || used.has(field)) invalid('Each destination field can be mapped only once.');
    used.add(field);
    return field as ImportField;
  });
}

export function parseCustomerCsv(source: string) {
  const { headers, rows } = readCustomerCsv(source);
  const mapping = suggestMapping(headers);
  return rows.map(row => ({
    row: row.row,
    values: row.error ? null : mapRow(row.fields, mapping),
  }));
}

export function mapRow(fields: string[], mapping: ImportMapping) {
  const values: Partial<Record<ImportField, string>> = {};
  mapping.forEach((field, index) => { if (field) values[field] = fields[index]?.trim() ?? ''; });
  return values;
}

export function exportCsv<Field extends string>(fields: readonly Field[], rows: readonly Partial<Record<Field, string>>[]) {
  function escape(value: string) {
    const safe = /^[\s\uFEFF]*[=+\-@]|^[\t\r\n]/.test(value) ? "'" + value : value;
    return '"' + safe.replaceAll('"', '""') + '"';
  }
  return [fields.join(','), ...rows.map(row => fields.map(field => escape(row[field] ?? '')).join(','))].join('\r\n') + '\r\n';
}

export function customerCsv(rows: readonly Partial<Record<typeof csvFields[number], string>>[]) {
  return exportCsv(csvFields, rows);
}
