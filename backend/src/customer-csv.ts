import { csvFields } from '../../shared/customers.ts';
import { invalid } from './customer-validation.ts';

export function parseCustomerCsv(source: string) {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let state: 'plain' | 'quoted' | 'closed' = 'plain';
  function endCell() { row.push(cell); cell = ''; state = 'plain'; }
  function endRow() {
    endCell();
    if (row.some(field => field.trim())) rows.push(row);
    row = [];
    if (rows.length > 1001) invalid('CSV supports up to 1,000 records.');
  }
  const input = source.replace(/^\uFEFF/, '');
  for (let i = 0; i < input.length; i++) {
    const char = input[i];
    if (state === 'quoted') {
      if (char === '"' && input[i + 1] === '"') { cell += '"'; i++; }
      else if (char === '"') state = 'closed';
      else cell += char;
    } else if (char === ',') endCell();
    else if (char === '\r' || char === '\n') {
      if (char === '\r' && input[i + 1] === '\n') i++;
      endRow();
    } else if (char === '"' && state === 'plain' && !cell) state = 'quoted';
    else if (state === 'closed' || char === '"') invalid('Malformed CSV quoting.');
    else cell += char;
  }
  if (state === 'quoted') invalid('Unclosed CSV quote.');
  endRow();
  const header = rows.shift()?.map(field => field.trim());
  if (!header?.includes('reference') || new Set(header).size !== header.length || header.some(field => !csvFields.some(key => key === field))) {
    invalid('Use the template headers, including reference, with no duplicate or unsupported columns.');
  }
  if (!rows.length) invalid('CSV contains no customer records.');
  return rows.map((fields, index) => ({
    row: index + 2,
    values: fields.length === header.length ? Object.fromEntries(header.map((key, i) => [key, fields[i]])) : null,
  }));
}

export function customerCsv(rows: readonly Record<string, string>[]) {
  function escape(value: string) {
    const safe = /^[\s\uFEFF]*[=+\-@]|^[\t\r\n]/.test(value) ? "'" + value : value;
    return '"' + safe.replaceAll('"', '""') + '"';
  }
  return [csvFields.join(','), ...rows.map(row => csvFields.map(field => escape(row[field] ?? '')).join(','))].join('\r\n') + '\r\n';
}
