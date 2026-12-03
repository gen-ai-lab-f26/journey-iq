import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router';
import { channels, consentValues, csvFields, interactionChannels, type CustomerInput, type CustomerList, type CustomerProfileData, type CustomerRecord, type ImportRow } from '../../shared/customers.ts';
import { lifecycleLabels, type WorkspaceView } from '../../shared/workspace.ts';
import { customerApi, message } from './customer-api.ts';
import { Badge, Card, Empty, Field, Heading, Loading, Table, money } from './ui.tsx';

type Props = { refresh: () => void };
const stageOptions = Object.entries(lifecycleLabels);
const labels: Partial<Record<keyof CustomerInput, string>> = {
  reference: 'Customer reference', firstName: 'First name', lastName: 'Last name', email: 'Email', phone: 'Phone',
  company: 'Company', jobTitle: 'Job title', location: 'Location', source: 'Acquisition source', tags: 'Tags (comma-separated)',
  preferences: 'Customer preferences', notes: 'Profile notes',
};
const blank = Object.fromEntries(csvFields.map(key => [key, ''])) as CustomerInput;
const dateToday = () => new Date().toISOString().slice(0, 10);

function Modal({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return <dialog ref={ref} aria-label={title} onCancel={event => { event.preventDefault(); close(); }} className="crm-dialog">
    <div className="dialog-title"><h2>{title}</h2><button className="button" onClick={close}>Close</button></div>
    {children}
  </dialog>;
}

function Alert({ text }: { text: string }) {
  return text ? <p role="alert" className="notice crm-error">{text}</p> : null;
}

function Select({ label, value, set, options }: { label: string; value: string; set: (value: string) => void; options: readonly (readonly [string, string])[] }) {
  return <Field label={label}><select className="field" value={value} onChange={event => set(event.target.value)}>
    {options.map(([key, name]) => <option key={key} value={key}>{name}</option>)}
  </select></Field>;
}
const options = (values: readonly string[]) => values.map(value => [value, value[0].toUpperCase() + value.slice(1)] as const);

function CustomerForm({ existing, close, done }: { existing?: CustomerRecord; close: () => void; done: (record: CustomerRecord) => void }) {
  const [data, setData] = useState<CustomerInput>(() => existing ? { ...existing, firstName: existing.firstName || (!existing.lastName && !existing.company ? existing.name : '') } : { ...blank, reference: crypto.randomUUID(), type: 'individual' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const update = (key: keyof CustomerInput) => (value: string) => setData(old => ({ ...old, [key]: value }));
  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setError('');
    try {
      done(await customerApi<CustomerRecord>(existing ? '/' + encodeURIComponent(existing.id) : '', existing ? 'PUT' : 'POST', data));
    } catch (failure) { setError(message(failure)); }
    finally { setBusy(false); }
  }
  return <Modal title={existing ? 'Edit customer' : 'Add customer'} close={close}>
    <form className="crm-form" onSubmit={submit}>
      <p className="card-detail">Enter a customer reference and a name or company. Other fields are optional.</p>
      <div className="form-grid">
        {(['reference','firstName','lastName','email','phone','company','jobTitle','location','source','tags'] as const).map(key =>
          <Field key={key} label={labels[key]!}><input className="field" required={key === 'reference'} type={key === 'email' ? 'email' : key === 'phone' ? 'tel' : 'text'} value={data[key]} onChange={event => update(key)(event.target.value)} /></Field>)}
        <Select label="Customer type" value={data.type} set={update('type')} options={options(['individual','business'])} />
        <Select label="Lifecycle stage" value={data.lifecycle} set={update('lifecycle')} options={[[ '', 'Unassigned'], ...stageOptions.filter(([key]) => key !== 'unknown')]} />
        <Select label="Preferred channel" value={data.preferredChannel} set={update('preferredChannel')} options={[[ '', 'Unspecified'], ...options(channels)]} />
        {channels.map(channel => <Select key={channel} label={`${channel.toUpperCase()} consent`} value={data[`${channel}Consent`] || 'unknown'} set={update(`${channel}Consent`)} options={options(consentValues)} />)}
      </div>
      {(['preferences', 'notes'] as const).map(key => <Field key={key} label={labels[key]!}><textarea className="field" value={data[key]} onChange={event => update(key)(event.target.value)} /></Field>)}
      <Alert text={error} /><button className="button primary" disabled={busy}>{busy ? 'Saving…' : 'Save customer'}</button>
    </form>
  </Modal>;
}

function Importer({ close, done }: { close: () => void; done: (notice: string) => void }) {
  const [csv, setCsv] = useState('');
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [skip, setSkip] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const invalid = rows.filter(row => row.error).length;
  const duplicates = rows.filter(row => row.duplicate).length;
  async function run(commit: boolean) {
    setBusy(true); setError('');
    if (!commit) { setRows([]); setSkip(false); }
    try {
      if (commit) {
        const summary = await customerApi<{ imported: number; skipped: number }>('/import', 'POST', { csv, skipDuplicates: skip, confirm: true });
        done(`Imported ${summary.imported} customers. Skipped ${summary.skipped} duplicates.`);
      } else setRows(await customerApi<ImportRow[]>('/import/preview', 'POST', { csv }));
    } catch (failure) { setError(message(failure)); }
    finally { setBusy(false); }
  }
  return <Modal title="Import customers" close={close}>
    <div className="crm-form">
      <p>Use the template header names. Reference and a name or company are required.</p>
      <a className="text-link" href="/api/customers/template">Download CSV template</a>
      <Field label="Customer CSV"><input type="file" className="field" accept=".csv,text/csv" disabled={busy} onChange={async event => {
        setRows([]); setSkip(false); setCsv(''); setError('');
        const file = event.target.files?.[0];
        if (!file) return;
        if (file.size > 500000) { setError('CSV must be smaller than 500 KB.'); return; }
        setBusy(true);
        try { setCsv(await file.text()); } catch (failure) { setError(message(failure)); }
        finally { setBusy(false); }
      }} /></Field>
      <button className="button" disabled={!csv || busy} onClick={() => void run(false)}>Preview import</button>
      <Alert text={error} />
      {rows.length > 0 && <>
        <p role="status">{rows.length} rows · {invalid} invalid · {duplicates} duplicates</p>
        <div className="preview-scroll"><Table label="Import preview" columns={['Row','Reference','Customer','Result']} rows={rows.map(row => ({ id: String(row.row), cells: [row.row,row.reference,row.name,row.error ?? (row.duplicate ? 'Duplicate' : 'Ready')] }))} /></div>
        {duplicates > 0 && <label><input type="checkbox" checked={skip} onChange={event => setSkip(event.target.checked)} /> Skip duplicate rows and preserve existing records</label>}
        <button className="button primary" disabled={busy || Boolean(invalid) || (duplicates > 0 && !skip)} onClick={() => void run(true)}>Confirm import</button>
      </>}
    </div>
  </Modal>;
}

export function Customers({ refresh }: Props) {
  const [params, setParams] = useSearchParams();
  const [data, setData] = useState<CustomerList | null>(null);
  const [error, setError] = useState('');
  const location = useLocation();
  const [notice, setNotice] = useState<string>(location.state?.notice ?? '');
  const [request, setRequest] = useState(0);
  const [modal, setModal] = useState<'add' | 'import' | null>(null);
  const query = params.toString();
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setError('');
      void customerApi<CustomerList>('?' + query, 'GET', undefined, controller.signal).then(setData).catch(failure => {
        if (!controller.signal.aborted) setError(message(failure));
      });
    }, 150);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query, request]);
  const set = (key: string) => (value: string) => setParams(previous => {
    const next = new URLSearchParams(previous);
    if (key !== 'page') next.delete('page');
    if (value) next.set(key, value); else next.delete(key);
    return next;
  }, { replace: key === 'search' });
  function updated(text: string) { setModal(null); setNotice(text); setRequest(value => value + 1); refresh(); }
  return <>
    <Heading title="Customers" detail="Manage customer records and communication preferences." actions={<div className="actions">
      <a className="button" href={'/api/customers/export?' + query}>Export CSV</a>
      <button className="button" onClick={() => setModal('import')}>Import CSV</button>
      <button className="button primary" onClick={() => setModal('add')}>Add customer</button>
    </div>} />
    {notice && <p className="notice" role="status">{notice}</p>}
    <Alert text={error} />{error && <button className="button" onClick={() => setRequest(value => value + 1)}>Retry</button>}
    {!data && !error && <Loading />}
    {data && <Card title="Customer directory" detail={`${data.total} total customers · ${data.granted} with email consent · ${data.matched} matching`}>
      <div className="customer-filters">
        <Field label="Search customers"><input className="field" type="search" placeholder="Name, email, phone, company, tags" value={params.get('search') ?? ''} onChange={event => set('search')(event.target.value)} /></Field>
        <Select label="Lifecycle stage" value={params.get('lifecycle') ?? ''} set={set('lifecycle')} options={[[ '', 'All stages'], ...stageOptions]} />
        <Select label="Customer type" value={params.get('type') ?? ''} set={set('type')} options={[[ '', 'All types'], ...options(['individual','business'])]} />
        <Select label="Acquisition source" value={params.get('source') ?? ''} set={set('source')} options={[[ '', 'All sources'], ...data.sources.map(value => [value,value] as const)]} />
        <Select label="Email consent" value={params.get('consent') ?? ''} set={set('consent')} options={[[ '', 'All consent states'], ...options(consentValues)]} />
        <Select label="Sort by" value={params.get('sort') ?? 'name'} set={set('sort')} options={[[ 'name','Name'],['company','Company'],['lifecycle','Lifecycle'],['createdAt','Created'],['updatedAt','Last modified']]} />
        <Select label="Sort direction" value={params.get('direction') ?? 'asc'} set={set('direction')} options={[[ 'asc','Ascending'],['desc','Descending']]} />
      </div>
      {data.records.length ? <Table label="Customer records" columns={['Customer','Contact','Type','Lifecycle','Email consent']} rows={data.records.map(item => ({ id: item.id, cells: [
        <><Link className="text-link" to={'/customers/' + encodeURIComponent(item.id)}>{item.name}</Link><small>{item.company || item.reference}</small></>,
        <>{item.email || '—'}{item.phone && <small>{item.phone}</small>}</>, <Badge>{item.type}</Badge>,
        <Badge>{lifecycleLabels[(item.lifecycle || 'unknown') as keyof typeof lifecycleLabels]}</Badge>, <Badge>{item.emailConsent}</Badge>,
      ] }))} /> : <Empty title={data.total ? 'No matching customers' : 'No customers yet'} detail={data.total ? 'Adjust the search or filters.' : 'Add a customer or import a CSV to get started.'} />}
      {data.pages > 1 && <div className="actions" aria-label="Customer pages">
        <button className="button" disabled={data.page === 1} onClick={() => set('page')(String(data.page - 1))}>Previous</button>
        <span>Page {data.page} of {data.pages}</span>
        <button className="button" disabled={data.page === data.pages} onClick={() => set('page')(String(data.page + 1))}>Next</button>
      </div>}
    </Card>}
    {modal === 'add' && <CustomerForm close={() => setModal(null)} done={() => updated('Customer added.')} />}
    {modal === 'import' && <Importer close={() => setModal(null)} done={updated} />}
  </>;
}

type History = 'notes' | 'transactions' | 'interactions';

function RecordHistory({ kind, id, offerings, currency, close, done }: { kind: History; id: string; offerings: WorkspaceView['offerings']; currency: string; close: () => void; done: () => void }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    let payload: Record<string, unknown> = data;
    if (kind === 'transactions') {
      const currency = String(data.currency).toUpperCase();
      const value = String(data.amount);
      if (!/^[A-Z]{3}$/.test(currency) || !/^\d+(?:\.\d+)?$/.test(value)) { setError('Enter a valid amount and currency.'); return; }
      const digits = new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2;
      const [whole, fraction = ''] = value.split('.');
      if (fraction.length > digits) { setError(`Use no more than ${digits} decimal places for ${currency}.`); return; }
      payload = { ...data, currency, amount: Number(whole + fraction.padEnd(digits, '0')), quantity: Number(data.quantity) };
    }
    setError(''); setBusy(true);
    try { await customerApi('/' + encodeURIComponent(id) + '/' + kind, 'POST', payload); done(); }
    catch (failure) { setError(message(failure)); }
    finally { setBusy(false); }
  }
  return <Modal title={kind === 'notes' ? 'Add note' : kind === 'transactions' ? 'Record transaction' : 'Record interaction'} close={close}>
    <form className="crm-form" onSubmit={submit}>
      {kind !== 'notes' && <Field label="Date"><input className="field" type="date" name="date" defaultValue={dateToday()} required /></Field>}
      <Field label={kind === 'notes' ? 'Note' : 'Description'}><textarea className="field" name="description" required maxLength={4000} /></Field>
      {kind === 'transactions' && <div className="form-grid">
        <Field label="Offering"><select className="field" name="offering"><option value="">No offering</option>{offerings.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
        <Field label="Quantity"><input className="field" type="number" name="quantity" min={1} max={100000} defaultValue={1} required /></Field>
        <Field label="Total amount"><input className="field" name="amount" inputMode="decimal" required /></Field>
        <Field label="Currency"><input className="field" name="currency" defaultValue={currency} required maxLength={3} /></Field>
      </div>}
      {kind === 'interactions' && <Field label="Channel"><select className="field" name="channel">{options(interactionChannels).map(([key,label]) => <option key={key} value={key}>{label}</option>)}</select></Field>}
      {kind !== 'notes' && <Field label="Notes"><textarea className="field" name="notes" maxLength={4000} /></Field>}
      <Alert text={error} /><button className="button primary" disabled={busy}>{busy ? 'Saving…' : 'Save entry'}</button>
    </form>
  </Modal>;
}

export function CustomerProfile({ refresh, workspace }: Props & { workspace: WorkspaceView }) {
  const { customerId = '' } = useParams();
  const path = '/' + encodeURIComponent(customerId);
  const navigate = useNavigate();
  const [data, setData] = useState<CustomerProfileData | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [request, setRequest] = useState(0);
  const [modal, setModal] = useState<'edit' | 'delete' | History | null>(null);
  const [deleteError, setDeleteError] = useState('');
  const [deleting, setDeleting] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    void customerApi<CustomerProfileData>(path, 'GET', undefined, controller.signal).then(setData).catch(failure => {
      if (!controller.signal.aborted) setError(message(failure));
    });
    return () => controller.abort();
  }, [path, request]);

  function updated(text: string) { setModal(null); setNotice(text); setRequest(value => value + 1); refresh(); }
  async function remove() {
    setDeleting(true); setDeleteError('');
    try {
      await customerApi(path, 'DELETE', { confirm: true });
      refresh();
      navigate('/customers', { replace: true, state: { notice: 'Customer deleted.' } });
    } catch (failure) { setDeleteError(message(failure)); }
    finally { setDeleting(false); }
  }
  if (!data && !error) return <Loading />;
  const customer = data?.customer;
  if (!data || !customer) return <><Link className="text-link" to="/customers">Back to customers</Link><Heading title="Customer profile" detail="View a saved customer record." /><Alert text={error} /></>;

  const spending = new Map<string, number>();
  for (const entry of data.transactions) spending.set(entry.currency, (spending.get(entry.currency) ?? 0) + entry.amount);
  const fields: [string, string][] = [
    ['Reference', customer.reference], ['Email', customer.email], ['Phone', customer.phone], ['Company', customer.company],
    ['Job title', customer.jobTitle], ['Type', customer.type], ['Location', customer.location], ['Acquisition source', customer.source],
    ['Lifecycle stage', lifecycleLabels[(customer.lifecycle || 'unknown') as keyof typeof lifecycleLabels]], ['Tags', customer.tags],
    ['Created', customer.createdAt], ['Last modified', customer.updatedAt],
  ];
  return <>
    <Link className="text-link back-link" to="/customers">Back to customers</Link>
    <Heading title={customer.name} detail={`Customer profile · ${customer.reference}`} actions={<div className="actions">
      <button className="button" onClick={() => setModal('edit')}>Edit customer</button>
      <button className="button" onClick={() => { setModal('delete'); setDeleteError(''); }}>Delete customer</button>
    </div>} />
    {notice && <p className="notice" role="status">{notice}</p>}<Alert text={error} />
    <div className="dashboard-grid">
      <Card title="Contact and company"><dl className="definition">{fields.map(([label, value]) => <div className="definition-row" key={label}><dt>{label}</dt><dd>{value || '—'}</dd></div>)}</dl></Card>
      <Card title="Preferences and marketing consent"><dl className="definition">
        <dt>Preferred channel</dt><dd>{customer.preferredChannel || '—'}</dd><dt>Preferences</dt><dd>{customer.preferences || '—'}</dd>
        {channels.map(channel => <div className="definition-row" key={channel}><dt>{channel.toUpperCase()} consent</dt><dd><Badge>{customer[`${channel}Consent`]}</Badge></dd></div>)}
      </dl></Card>
      <Card title="Recorded spending" detail="Completed transactions, separate by currency.">
        <dl className="definition"><dt>Total recorded spending</dt><dd>{[...spending].map(([currency, minor]) => money(minor, currency)).join(' · ') || '—'}</dd>
          <dt>Recorded transactions</dt><dd>{new Set(data.transactions.map(item => item.transactionId)).size}</dd>
          <dt>Last transaction</dt><dd>{data.transactions[0]?.date.slice(0,10) ?? '—'}</dd></dl>
      </Card>
      <Card title="Customer notes">{customer.notes && <p className="card-detail">{customer.notes}</p>}
        {data.notes.length ? <ul className="activity-list">{data.notes.map(item => <li key={item.id}><span>{item.description}</span><time>{item.date}</time></li>)}</ul>
          : !customer.notes && <Empty title="No notes" detail="Notes you add will appear here." />}
        <div className="actions"><button className="button" onClick={() => setModal('notes')}>Add note</button></div>
      </Card>
    </div>
    <Card title="Transaction history">
      {data.transactions.length ? <Table label="Transactions" columns={['Date','Description','Offering','Quantity','Total','Notes']} rows={data.transactions.map(item => ({
        id: item.id, cells: [item.date.slice(0,10),item.description,item.offering ?? '—',item.quantity,money(item.amount,item.currency),item.notes || '—'],
      }))} /> : <Empty title="No recorded transactions" detail="Record a transaction to track customer spending." />}
      <div className="actions"><button className="button" onClick={() => setModal('transactions')}>Record transaction</button></div>
    </Card>
    <Card title="Interaction history" detail="Log interactions that took place outside JourneyIQ.">
      {data.interactions.length ? <Table label="Interactions" columns={['Date','Channel','Description','Notes']} rows={data.interactions.map(item => ({
        id: item.id, cells: [item.date.slice(0,10),item.channel,item.description,item.notes || '—'],
      }))} /> : <Empty title="No interactions recorded" detail="Record a conversation, support request, or other interaction." />}
      <div className="actions"><button className="button" onClick={() => setModal('interactions')}>Record interaction</button></div>
    </Card>
    <div className="dashboard-grid">
      <Card title="Activity timeline">{data.activity.length ? <ul className="activity-list">{data.activity.map(item => <li key={item.id}><span>{item.description}</span><time>{item.date}</time></li>)}</ul> : <Empty title="No activity recorded" detail="Updates to this record will appear here." />}</Card>
      <Card title="Associated journeys and campaigns" detail="AI journey generation is unavailable.">
        {data.journeys.length || data.campaigns.length ? <ul className="simple-list">{data.journeys.map(item => <li key={'journey-' + item.id}>Journey · {item.objective}</li>)}{data.campaigns.map(item => <li key={'campaign-' + item.id}>Campaign · {item.name}</li>)}</ul>
          : <Empty title="No linked records" detail="Saved journeys and campaigns associated with this customer will appear here." />}
      </Card>
    </div>
    {modal === 'edit' && <CustomerForm existing={customer} close={() => setModal(null)} done={() => updated('Customer updated.')} />}
    {modal === 'delete' && <Modal title="Delete customer?" close={() => setModal(null)}>
      <div className="crm-form"><p>Remove {customer.name} from the directory? Recorded transaction and interaction history will be retained.</p>
        <Alert text={deleteError} /><button className="button primary" disabled={deleting} onClick={() => void remove()}>{deleting ? 'Deleting…' : 'Confirm deletion'}</button></div>
    </Modal>}
    {(modal === 'notes' || modal === 'transactions' || modal === 'interactions') && <RecordHistory kind={modal} id={customer.id} offerings={workspace.offerings}
      currency={workspace.workspace?.currency ?? 'USD'} close={() => setModal(null)} done={() => updated('Entry saved.')} />}
  </>;
}
