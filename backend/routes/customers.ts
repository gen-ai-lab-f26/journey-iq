import { randomUUID } from 'node:crypto';
import { Router, json, type Request, type Response } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { channels, consentValues, interactionChannels, type CustomerInput, type ImportRow } from '../../shared/customers.ts';
import { lifecycleLabels } from '../../shared/workspace.ts';
import { customerCsv, parseCustomerCsv } from '../src/customer-csv.ts';
import { activity, atomic, duplicate, findCustomer, getWorkspace, profile, records, saveCustomer } from '../src/customer-store.ts';
import { choice, customerInput, dateValue, integer, invalid, object, string } from '../src/customer-validation.ts';
import { ApiError } from '../src/http.ts';

function success(response: Response, data: unknown, status = 200) {
  response.status(status).json({ ok: true, data });
}

function filters(request: Request) {
  const query = request.query;
  return {
    search: string(query.search, 'Search').toLowerCase(),
    lifecycle: choice(string(query.lifecycle, 'Lifecycle'), ['', ...Object.keys(lifecycleLabels)], 'lifecycle'),
    type: choice(string(query.type, 'Type'), ['', 'individual', 'business'], 'customer type'),
    source: string(query.source, 'Source', 250),
    consent: choice(string(query.consent, 'Consent'), ['', ...consentValues], 'consent'),
    sort: choice(string(query.sort, 'Sort') || 'name', ['name','company','lifecycle','createdAt','updatedAt'], 'sort'),
    direction: choice(string(query.direction, 'Direction') || 'asc', ['asc','desc'], 'direction'),
    page: integer(Number(string(query.page, 'Page') || '1'), 'page', 1, 100000),
  };
}

export function createCustomersRouter(db: DatabaseSync) {
  const router = Router();
  const parser = json({ limit: '1mb' });
  router.use('/customers', (request, response, next) => {
    if (['GET', 'HEAD'].includes(request.method)) return next();
    if (!request.is('application/json')) return next(new ApiError(415, 'JSON_REQUIRED', 'Use an application/json request.'));
    parser(request, response, error => {
      if (error) return next(new ApiError(error.status === 413 ? 413 : 400, 'INVALID_JSON', 'Invalid or oversized request body.'));
      next();
    });
  });
  function workspaceId() {
    const workspace = getWorkspace(db);
    if (!workspace) throw new ApiError(404, 'CUSTOMER_NOT_FOUND', 'Customer record was not found.');
    return workspace.id;
  }
  function filtered(request: Request) {
    const settings = filters(request);
    const workspace = getWorkspace(db);
    const all = workspace ? records(db, workspace.id) : [];
    const result = all.filter(customer =>
      (!settings.search || [customer.name,customer.email,customer.phone,customer.company,customer.tags,customer.reference].some(value => value.toLowerCase().includes(settings.search))) &&
      (!settings.lifecycle || (customer.lifecycle || 'unknown') === settings.lifecycle) &&
      (!settings.type || customer.type === settings.type) && (!settings.source || customer.source === settings.source) &&
      (!settings.consent || customer.emailConsent === settings.consent));
    const key = settings.sort as 'name' | 'company' | 'lifecycle' | 'createdAt' | 'updatedAt';
    result.sort((a, b) => (settings.direction === 'asc' ? 1 : -1) * a[key].localeCompare(b[key]) || a.id.localeCompare(b.id));
    return { all, result, page: settings.page };
  }

  router.get('/customers', (request, response) => {
    const { all, result, page } = filtered(request);
    const pages = Math.max(1, Math.ceil(result.length / 10));
    const current = Math.min(page, pages);
    success(response, { records: result.slice((current - 1) * 10, current * 10), total: all.length, matched: result.length,
      page: current, pages, sources: [...new Set(all.map(item => item.source).filter(Boolean))].sort(),
      granted: all.filter(item => item.emailConsent === 'granted').length });
  });
  router.get('/customers/template', (_request, response) => {
    response.attachment('journeyiq-customer-template.csv').type('text/csv').send(customerCsv([]));
  });
  router.get('/customers/export', (request, response) => {
    response.attachment('journeyiq-customers.csv').type('text/csv').send(customerCsv(filtered(request).result.map(item => ({
      ...item, firstName: item.firstName || (!item.lastName && !item.company ? item.name : ''),
    }))));
  });

  function review(source: string, workspace?: string) {
    const seenRefs = new Set<string>();
    const seenEmails = new Set<string>();
    return parseCustomerCsv(source).map(({ row, values }): { result: ImportRow; input?: CustomerInput } => {
      const result: ImportRow = { row, reference: values?.reference?.slice(0,250) ?? '', name: '' };
      try {
        if (!values) invalid('Column count does not match the header.');
        const input = customerInput(values);
        result.name = [input.firstName, input.lastName].filter(Boolean).join(' ') || input.company;
        const reference = input.reference.toLowerCase();
        result.duplicate = seenRefs.has(reference) || Boolean(input.email && seenEmails.has(input.email)) || Boolean(workspace && duplicate(db, workspace, input));
        if (!result.duplicate) {
          seenRefs.add(reference);
          if (input.email) seenEmails.add(input.email);
        }
        return { result, input };
      } catch (error) {
        if (!(error instanceof ApiError)) throw error;
        result.error = error.message;
        return { result };
      }
    });
  }
  router.post('/customers/import/preview', (request, response) => {
    const source = string(object(request.body).csv, 'CSV', 500000);
    success(response, review(source, getWorkspace(db)?.id).map(entry => entry.result));
  });
  router.post('/customers/import', (request, response) => {
    const body = object(request.body);
    if (body.confirm !== true || typeof body.skipDuplicates !== 'boolean') invalid('Confirm the import and specify how to handle duplicates.');
    const source = string(body.csv, 'CSV', 500000);
    const summary = atomic(db, () => {
      const workspace = getWorkspace(db, true)!;
      const entries = review(source, workspace.id);
      if (entries.some(entry => entry.result.error)) invalid('Correct invalid rows before importing.');
      const skipped = entries.filter(entry => entry.result.duplicate).length;
      if (skipped && !body.skipDuplicates) throw new ApiError(409, 'DUPLICATE_CUSTOMER', 'Review the duplicate rows and explicitly choose to skip or correct them.');
      for (const entry of entries) if (!entry.result.duplicate) saveCustomer(db, workspace.id, entry.input!);
      return { imported: entries.length - skipped, skipped };
    });
    success(response, summary, 201);
  });
  router.post('/customers', (request, response) => {
    const input = customerInput(request.body);
    success(response, atomic(db, () => saveCustomer(db, getWorkspace(db, true)!.id, input)), 201);
  });
  router.get('/customers/:id', (request, response) => success(response, profile(db, workspaceId(), request.params.id)));
  router.put('/customers/:id', (request, response) => {
    const input = customerInput(request.body);
    success(response, atomic(db, () => saveCustomer(db, workspaceId(), input, request.params.id)));
  });
  router.delete('/customers/:id', (request, response) => {
    if (object(request.body).confirm !== true) invalid('Confirm customer deletion.');
    atomic(db, () => {
      const workspace = workspaceId();
      findCustomer(db, workspace, request.params.id);
      db.prepare(`UPDATE customers SET deleted_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP,
        display_name=NULL,first_name=NULL,last_name=NULL,company=NULL,job_title=NULL,location=NULL,
        acquisition_source=NULL,preferred_channel=NULL,notes=NULL,tags_json='[]' WHERE workspace_id=? AND id=?`).run(workspace, request.params.id);
      for (const table of ['customer_contacts','customer_preferences','marketing_consents','customer_notes']) {
        db.prepare(`DELETE FROM ${table} WHERE workspace_id=? AND customer_id=?`).run(workspace, request.params.id);
      }
      activity(db, workspace, request.params.id, 'customer_deleted');
    });
    success(response, { deleted: true });
  });

  router.post('/customers/:id/:history', (request, response) => {
    const body = object(request.body);
    const { id, history } = request.params;
    const description = string(body.description, 'Description', 4000);
    if (!description) invalid('Description is required.');
    const workspace = workspaceId();
    const entryId = randomUUID();
    atomic(db, () => {
      findCustomer(db, workspace, id);
      if (history === 'notes') {
        db.prepare('INSERT INTO customer_notes(workspace_id,id,customer_id,body) VALUES (?,?,?,?)').run(workspace,entryId,id,description);
        activity(db,workspace,id,'customer_note_added');
      } else if (history === 'transactions') {
        const date = dateValue(body.date);
        const quantity = integer(body.quantity, 'quantity', 1, 100000);
        const amount = integer(body.amount, 'amount in minor units', 0, 100000000000);
        const currency = string(body.currency, 'Currency', 3).toUpperCase();
        if (!/^[A-Z]{3}$/.test(currency)) invalid('Use a three-letter currency code.');
        const offering = string(body.offering, 'Offering ID') || null;
        if (offering && !db.prepare('SELECT id FROM offerings WHERE workspace_id=? AND id=?').get(workspace,offering)) invalid('Offering was not found.');
        db.prepare(`INSERT INTO customer_transactions(workspace_id,id,customer_id,date,description,offering_id,quantity,amount_minor,currency,notes)
          VALUES (?,?,?,?,?,?,?,?,?,?)`).run(workspace,entryId,id,date,description,offering,quantity,amount,currency,string(body.notes,'Notes',4000));
        activity(db,workspace,id,'customer_transaction_recorded');
      } else if (history === 'interactions') {
        const channel = choice(string(body.channel,'Channel'),interactionChannels,'interaction channel');
        db.prepare(`INSERT INTO customer_interactions(workspace_id,id,customer_id,kind,channel,occurred_at,source,description,notes,created_at)
          VALUES (?,?,?,?,?,?,'manual',?,?,CURRENT_TIMESTAMP)`).run(workspace,entryId,id,channel,channels.some(value=>value===channel) ? channel : null,dateValue(body.date),description,string(body.notes,'Notes',4000));
        activity(db,workspace,id,'customer_interaction_recorded');
      } else throw new ApiError(404, 'NOT_FOUND', 'Unknown customer history type.');
    });
    success(response, { id: entryId }, 201);
  });
  return router;
}
