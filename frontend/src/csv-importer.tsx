import { useState } from 'react';
import type { ImportInspection, ImportPreview, ImportSummary } from '../../shared/customers.ts';
import { crmApi, message } from './customer-api.ts';
import { Alert, Field, Modal, Table } from './ui.tsx';

const importSteps = ['Upload', 'Map Fields', 'Preview', 'Confirm'] as const;

export function CsvImporter<FieldName extends string>({
  close, done, resource, fields, labels, mapped, mappingHelp,
}: {
  close: () => void;
  done: (notice: string) => void;
  resource: 'customers' | 'offerings';
  fields: readonly FieldName[];
  labels: Record<FieldName, string>;
  mapped: (mapping: (FieldName | null)[]) => boolean;
  mappingHelp: string;
}) {
  const [step, setStep] = useState(0);
  const [fileName, setFileName] = useState('');
  const [csv, setCsv] = useState('');
  const [inspection, setInspection] = useState<ImportInspection<FieldName> | null>(null);
  const [mapping, setMapping] = useState<(FieldName | null)[]>([]);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [summary, setSummary] = useState<ImportSummary | null>(null);
  const [skipInvalid, setSkipInvalid] = useState(false);
  const [skipDuplicates, setSkipDuplicates] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [page, setPage] = useState(0);
  const request = <T,>(path: string, method: string, body: unknown) => crmApi<T>(resource, path, method, body);
  const navigate = (next: number) => { setError(''); setStep(next); };
  const confirms = Boolean(preview?.valid && (!preview.invalid || skipInvalid) && (!preview.duplicates || skipDuplicates));

  async function run(action: 'columns' | 'preview' | 'confirm') {
    setBusy(true); setError('');
    try {
      if (action === 'columns') {
        const details = await request<ImportInspection<FieldName>>('/import/columns', 'POST', { csv });
        setInspection(details); setMapping(details.suggested); setStep(1);
      } else if (action === 'preview') {
        setPreview(await request<ImportPreview>('/import/preview', 'POST', { csv, mapping }));
        setSkipInvalid(false); setSkipDuplicates(false); setPage(0); setStep(2);
      } else {
        const result = await request<ImportSummary>('/import', 'POST', { csv, mapping, skipInvalid, skipDuplicates, confirm: true });
        setSummary(result);
        done(`Imported ${result.imported} ${resource}. Skipped ${result.skipped} records.`);
      }
    } catch (failure) { setError(message(failure)); }
    finally { setBusy(false); }
  }

  return <Modal title={summary ? 'Import complete' : 'Import ' + resource} close={busy ? () => {} : close}>
    <div className="crm-form">
      <ol className="import-steps" aria-label="Import progress">{importSteps.map((label, index) =>
        <li key={label} aria-current={index === step ? 'step' : undefined}><span>{index + 1}</span>{label}</li>)}</ol>
      <Alert text={error} />
      {step === 0 && <>
        <p>Upload a CSV from your CRM or spreadsheet. References are generated when missing.</p>
        <a className="text-link" href={'/api/' + resource + '/template'}>Download optional template</a>
        <Field label={resource === 'customers' ? 'Customer CSV' : 'Offering CSV'}><input type="file" className="field" accept=".csv,text/csv" disabled={busy} onChange={async event => {
          setCsv(''); setFileName(''); setError('');
          const file = event.target.files?.[0];
          if (!file) return;
          if (file.size > 500000) { setError('CSV must be 500 KB or smaller.'); return; }
          setBusy(true);
          try { setCsv(await file.text()); setFileName(file.name); }
          catch (failure) { setError(message(failure)); }
          finally { setBusy(false); }
        }} /></Field>
        {fileName && <p className="card-detail">{fileName}</p>}
        <div className="actions"><button className="button primary" disabled={!csv || busy} onClick={() => void run('columns')}>Map fields</button></div>
      </>}
      {step === 1 && inspection && <>
        <p><strong>{inspection.total} records detected.</strong> Review suggested matches. Skip columns you don’t need.</p>
        <p className="card-detail">{mappingHelp}</p>
        <div className="import-mapping">{inspection.columns.map((column, index) => <div className="import-column" key={index}>
          <div><strong>{column.header || `Unnamed column ${index + 1}`}</strong>{column.examples.length > 0 && <small>{column.examples.join(' · ')}</small>}</div>
          <Field label={`Destination for ${column.header || 'column ' + (index + 1)}`}>
            <select className="field" value={mapping[index] ?? ''} disabled={busy} onChange={event => {
              const next = (event.target.value || null) as FieldName | null;
              setMapping(old => old.map((field, columnIndex) => columnIndex === index ? next : field));
            }}>
              <option value="">Skip column</option>
              {fields.map(field => <option key={field} value={field} disabled={mapping.some((used, columnIndex) => used === field && columnIndex !== index)}>{labels[field]}</option>)}
            </select>
          </Field>
        </div>)}</div>
        <div className="actions"><button className="button" disabled={busy} onClick={() => navigate(0)}>Back</button>
          <button className="button primary" disabled={busy || !mapped(mapping)} onClick={() => void run('preview')}>Preview import</button></div>
      </>}
      {step === 2 && preview && <>
        <p role="status">{preview.total} detected · {preview.valid} ready · {preview.invalid} invalid · {preview.duplicates} potential duplicates</p>
        <p className="card-detail">{preview.missing} missing required information · {preview.unmapped} unmapped columns</p>
        {inspection && preview.unmapped > 0 && <p className="card-detail">Skipped columns: {inspection.columns.flatMap((column, index) => mapping[index] === null ? [column.header || `Column ${index + 1}`] : []).join(', ')}</p>}
        <div className="preview-scroll"><Table label="Import preview" columns={['CSV line','Reference','Customer','Result']}
          rows={preview.rows.slice(page * 25, (page + 1) * 25).map(row => ({ id: String(row.row), cells: [row.row, row.reference || 'Generated on import', row.name || '—', row.error ?? (row.duplicate ? 'Potential duplicate' : 'Ready')] }))} /></div>
        {preview.rows.length > 25 && <div className="actions"><button className="button" disabled={!page} onClick={() => setPage(page - 1)}>Previous rows</button>
          <span>Page {page + 1} of {Math.ceil(preview.rows.length / 25)}</span>
          <button className="button" disabled={(page + 1) * 25 >= preview.rows.length} onClick={() => setPage(page + 1)}>Next rows</button></div>}
        {preview.invalid > 0 && <label><input type="checkbox" checked={skipInvalid} onChange={event => setSkipInvalid(event.target.checked)} /> Skip invalid records</label>}
        {preview.duplicates > 0 && <label><input type="checkbox" checked={skipDuplicates} onChange={event => setSkipDuplicates(event.target.checked)} /> Skip duplicate records and keep existing records</label>}
        {!preview.valid && <p>Correct the mapping or CSV to make at least one record ready.</p>}
        <div className="actions"><button className="button" onClick={() => navigate(1)}>Back</button><button className="button primary" disabled={!confirms} onClick={() => navigate(3)}>Review confirmation</button></div>
      </>}
      {step === 3 && preview && !summary && <>
        <p>Import <strong>{preview.valid}</strong> new {resource} and skip <strong>{preview.invalid + preview.duplicates}</strong> records. Existing records will be preserved.</p>
        <div className="actions"><button className="button" disabled={busy} onClick={() => navigate(2)}>Back</button>
          <button className="button primary" disabled={busy || !confirms} onClick={() => void run('confirm')}>{busy ? 'Importing…' : 'Confirm import'}</button></div>
      </>}
      {summary && <>
        <dl className="definition"><dt>Imported</dt><dd>{summary.imported}</dd><dt>Skipped</dt><dd>{summary.skipped}</dd>
          <dt>Duplicate records</dt><dd>{summary.duplicates}</dd><dt>Invalid records skipped</dt><dd>{summary.invalid}</dd><dt>Failed</dt><dd>{summary.failed}</dd></dl>
        <div className="actions"><button className="button primary" onClick={close}>Done</button></div>
      </>}
    </div>
  </Modal>;
}

