import { useEffect, useRef, type ReactNode } from 'react';
import { CircleAlert, Inbox, LoaderCircle, X } from 'lucide-react';

export function Heading({ title, detail, actions }: { title: string; detail: string; actions?: ReactNode }) {
  return <header className="page-heading"><div><h1>{title}</h1><p>{detail}</p></div>{actions}</header>;
}

export function Card({ title, detail, children }: { title: string; detail?: string; children: ReactNode }) {
  return <section className="card"><h2>{title}</h2>{detail && <p className="card-detail">{detail}</p>}{children}</section>;
}

export function Empty({ title, detail }: { title: string; detail: string }) {
  return <div className="empty"><Inbox size={20} aria-hidden="true" /><strong>{title}</strong><p>{detail}</p></div>;
}

export function Loading() {
  return <p className="notice" role="status"><LoaderCircle className="animate-spin" size={17} aria-hidden="true" /> Loading workspace…</p>;
}

export function ErrorNotice({ retry }: { retry: () => void }) {
  return <div className="notice" role="alert"><CircleAlert size={17} aria-hidden="true" /> Workspace data could not be loaded.
    <button className="button" onClick={retry}>Retry</button></div>;
}

export function Badge({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'orange' | 'green' }) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="field-label">{label}{children}</label>;
}

export function Table({ label, columns, rows }: { label: string; columns: string[]; rows: { id: string; cells: ReactNode[] }[] }) {
  return <div className="table-scroll"><table aria-label={label}><thead><tr>{columns.map(column => <th key={column} scope="col">{column}</th>)}</tr></thead>
    <tbody>{rows.map(row => <tr key={row.id}>{row.cells.map((cell, index) => <td key={index}>{cell}</td>)}</tr>)}</tbody></table></div>;
}

export function InfoDialog({ title, children, trigger = 'About this feature' }: { title: string; children: ReactNode; trigger?: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  return <>
    <button className="button" onClick={() => dialog.current?.showModal()}>{trigger}</button>
    <dialog ref={dialog} aria-label={title}>
      <form method="dialog">
        <div className="dialog-title"><h2>{title}</h2><button className="button icon-button" aria-label="Close dialog"><X size={17} /></button></div>
        <div className="card-detail">{children}</div>
        <button className="button primary">Done</button>
      </form>
    </dialog>
  </>;
}

export function money(minor: number, currency: string) {
  const format = new Intl.NumberFormat('en', { style: 'currency', currency });
  const digits = format.resolvedOptions().maximumFractionDigits ?? 2;
  return format.format(minor / 10 ** digits);
}

export function Modal({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return <dialog ref={ref} aria-label={title} onCancel={event => { event.preventDefault(); close(); }} className="crm-dialog">
    <div className="dialog-title"><h2>{title}</h2><button className="button" onClick={close}>Close</button></div>
    {children}
  </dialog>;
}

export function Alert({ text }: { text: string }) {
  return text ? <p role="alert" className="notice crm-error">{text}</p> : null;
}

export function enumLabel(value: string) {
  if (value === 'sms') return 'SMS';
  const words = value === 'cross-selling' || value === 're-engagement'
    ? value
    : value.replace(/[-_]/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}
