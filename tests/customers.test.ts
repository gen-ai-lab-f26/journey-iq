import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { createApp } from '../backend/src/app.ts';
import { openDatabase } from '../database/connection.ts';
import { parseCustomerCsv, customerCsv } from '../backend/src/customer-csv.ts';

async function start(path: string) {
  const db = openDatabase(path);
  const server = createApp(db).listen(0, '127.0.0.1');
  try { await once(server, 'listening'); }
  catch (error) { db.close(); throw error; }
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const origin = `http://127.0.0.1:${address.port}/api`;
  return {
    async request(endpoint: string, method = 'GET', body?: unknown) {
      const response = await fetch(origin + endpoint, {
        method, ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
      });
      return { status: response.status, body: await response.json() };
    },
    async close() {
      try { await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())); }
      finally { db.close(); }
    },
  };
}
const fixture = { reference: 'FICTIONAL-01', firstName: 'Test', lastName: 'Record', email: 'record@example.test', phone: '+10000000000', company: 'Fictional Company', tags: 'training, demo', source: 'Event', type: 'business', lifecycle: 'at-risk', emailConsent: 'granted', smsConsent: 'denied' };

test('customer CRUD, filters, consent and histories persist across a service restart', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'journeyiq-customers-'));
  const path = join(directory, 'customers.sqlite');
  let app = await start(path);
  try {
    const created = await app.request('/customers', 'POST', fixture);
    assert.equal(created.status, 201);
    const id = created.body.data.id;
    const url = '/customers/' + id;
    const update = await app.request(url, 'PUT', { ...fixture, firstName: 'Updated' });
    assert.equal(update.body.data.name, 'Updated Record');
    for (const value of ['record@example.test', '+10000000000', 'Fictional Company', 'training', 'Updated']) {
      const search = await app.request('/customers?' + new URLSearchParams({ search: value, type: 'business', source: 'Event', lifecycle: 'at-risk', consent: 'granted' }));
      assert.equal(search.body.data.matched, 1);
    }
    assert.equal((await app.request('/customers?consent=denied')).body.data.matched, 0);
    assert.equal((await app.request('/customers', 'POST', { ...fixture, reference: 'other' })).status, 409);
    assert.equal((await app.request('/customers', 'POST', { ...fixture, reference: 'bad', email: 'malformed', emailConsent: 'maybe' })).status, 400);
    assert.equal((await app.request('/customers', 'POST', { ...fixture, reference: 'bad', email: '', emailConsent: 'maybe' })).status, 400);
    assert.equal((await app.request('/customers?sort=' + encodeURIComponent("' OR 1=1 --"))).status, 400);
    assert.equal((await app.request(url + '/transactions', 'POST', { description: 'Invalid', date: '2026-02-30', quantity: 1, amount: -1, currency: 'USD' })).status, 400);
    assert.equal((await app.request(url + '/transactions', 'POST', { description: 'Invalid', date: '2026-02-28', quantity: 1, amount: -1, currency: 'USD' })).status, 400);
    for (const [currency, amount] of [['USD', 1500], ['EUR', 900]] as const) {
      assert.equal((await app.request(url + '/transactions', 'POST', { description: 'Fixture transaction', date: '2026-02-28', quantity: 2, amount, currency })).status, 201);
    }
    assert.equal((await app.request(url + '/interactions', 'POST', { channel: 'meeting', date: '2026-02-28', description: 'Fictional meeting' })).status, 201);
    assert.equal((await app.request(url + '/notes', 'POST', { description: 'Fictional note' })).status, 201);
    assert.equal((await app.request(url, 'DELETE', {})).status, 400);
    await app.close();
    app = await start(path);
    const saved = (await app.request(url)).body.data;
    assert.equal(saved.customer.emailConsent, 'granted');
    assert.equal(saved.customer.smsConsent, 'denied');
    assert.equal(saved.customer.phoneConsent, 'unknown');
    assert.equal(saved.customer.name, 'Updated Record');
    assert.deepEqual(saved.transactions.map((item: { currency: string; amount: number }) => [item.currency, item.amount]).sort(), [['EUR', 900], ['USD', 1500]]);
    assert.equal(saved.interactions[0].channel, 'meeting');
    assert.equal(saved.notes[0].description, 'Fictional note');
    const dashboard = (await app.request('/workspace')).body.data;
    assert.deepEqual(dashboard.revenue, [{ currency: 'EUR', minor: 900 }, { currency: 'USD', minor: 1500 }]);
    assert.ok(dashboard.activity.length);
    assert.equal((await app.request(url, 'DELETE', { confirm: true })).status, 200);
    assert.equal((await app.request(url)).status, 404);
    assert.equal((await app.request('/customers')).body.data.total, 0);
  } finally {
    await app.close();
    await rm(directory, { recursive: true, force: true });
  }
});

test('CSV preview reports invalid and duplicate rows before atomic import', async () => {
  const app = await start(':memory:');
  try {
    const bad = 'reference,firstName,email\nA,Ada,invalid\nB,Babbage,b@example.test';
    const badPreview = await app.request('/customers/import/preview', 'POST', { csv: bad });
    assert.ok(badPreview.body.data[0].error);
    assert.equal((await app.request('/customers/import', 'POST', { csv: bad, confirm: true, skipDuplicates: false })).status, 400);
    assert.equal((await app.request('/customers')).body.data.total, 0);
    assert.equal((await app.request('/customers/import/preview', 'POST', { csv: 'reference,firstName\n1,"broken' })).status, 400);
    const csv = 'reference,firstName,email\nA,"Test, Person",a@example.test\na,Duplicate,d@example.test';
    const preview = await app.request('/customers/import/preview', 'POST', { csv });
    assert.equal(preview.body.data[1].duplicate, true);
    assert.equal((await app.request('/customers/import', 'POST', { csv, confirm: true, skipDuplicates: false })).status, 409);
    assert.deepEqual((await app.request('/customers/import', 'POST', { csv, confirm: true, skipDuplicates: true })).body.data, { imported: 1, skipped: 1 });
    assert.equal((await app.request('/customers/import/preview', 'POST', { csv })).body.data[0].duplicate, true);
    const quoted = customerCsv([{ reference: '=1+1', firstName: 'First," Last' }]);
    assert.equal(parseCustomerCsv(quoted)[0].values?.reference, "'=1+1");
    assert.equal(parseCustomerCsv(quoted)[0].values?.firstName, 'First," Last');
  } finally { await app.close(); }
});
