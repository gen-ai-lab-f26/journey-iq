import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { createApp } from '../backend/src/app.ts';
import { openDatabase } from '../database/connection.ts';
import { seedFictionalWorkspace } from '../database/seed.ts';
import { isHealthyResponse } from '../shared/api.ts';
import { parseApiPort } from '../shared/ports.ts';

test('migrations and fictional records persist across a database reopen', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'journeyiq-'));
  const path = join(directory, 'test.sqlite');
  try {
    const initial = openDatabase(path);
    try {
      assert.equal(seedFictionalWorkspace(initial), true);
      assert.equal(seedFictionalWorkspace(initial), false);
    } finally {
      initial.close();
    }
    const reopened = openDatabase(path);
    try {
      assert.equal(reopened.prepare('SELECT count(*) AS total FROM customers').get()?.total, 4);
      assert.equal(reopened.prepare('SELECT count(DISTINCT kind) AS total FROM offerings').get()?.total, 4);
      assert.equal(reopened.prepare('SELECT count(*) AS total FROM schema_migrations').get()?.total, 4);
      assert.deepEqual(reopened.prepare('PRAGMA foreign_key_check').all(), []);
      assert.throws(() => reopened.exec("INSERT INTO customer_preferences(workspace_id, customer_id, preference, value) VALUES ('fictional-demo','missing','channel','email')"), /FOREIGN KEY/);
      assert.throws(() => reopened.exec("UPDATE offerings SET inventory = -1"), /CHECK/);
    } finally {
      reopened.close();
    }
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('API exposes live health, validates requests, and returns consistent errors', async () => {
  const database = openDatabase(':memory:');
  const server = createApp(database).listen(0, '127.0.0.1');
  let databaseClosed = false;
  try {
    await once(server, 'listening');
    const address = server.address();
    assert.ok(address && typeof address === 'object');
    const origin = `http://127.0.0.1:${address.port}`;
    const health = await fetch(`${origin}/api/health`);
    assert.equal(health.status, 200);
    assert.equal(health.headers.get('cache-control'), 'no-store');
    assert.equal(health.headers.get('x-powered-by'), null);
    assert.ok(isHealthyResponse(await health.json()));
    const invalid = await fetch(`${origin}/api/health?unexpected=1`);
    assert.equal(invalid.status, 400);
    assert.equal((await invalid.json()).error.code, 'INVALID_REQUEST');
    const missing = await fetch(`${origin}/api/unknown`);
    assert.equal(missing.status, 404);
    assert.equal((await missing.json()).error.code, 'NOT_FOUND');
    database.close();
    databaseClosed = true;
    const unavailable = await fetch(`${origin}/api/health`);
    assert.equal(unavailable.status, 503);
    assert.equal((await unavailable.json()).error.code, 'DATABASE_UNAVAILABLE');
  } finally {
    try {
      if (server.listening) {
        await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
      }
    } finally {
      if (!databaseClosed) database.close();
    }
  }
});

test('API port settings reject invalid values', () => {
  assert.equal(parseApiPort(), 3001);
  assert.equal(parseApiPort('4100'), 4100);
  for (const value of ['0', '65536', '3.5', 'invalid']) {
    assert.throws(() => parseApiPort(value), /API_PORT/);
  }
});

test('workspace excludes other workspaces and presents recorded revenue and customer aggregates', async () => {
  const database = openDatabase(':memory:');
  seedFictionalWorkspace(database);
  const server = createApp(database).listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    const address = server.address();
    assert.ok(address && typeof address === 'object');
    const url = `http://127.0.0.1:${address.port}/api/workspace`;
    const response = await fetch(url);
    assert.equal(response.status, 200);
    const { data } = await response.json();
    assert.equal(data.workspace.fictional, 1);
    assert.equal(data.customers.length, 4);
    assert.equal(data.offerings.length, 4);
    assert.deepEqual(data.revenue, [{ currency: 'USD', minor: 16000 }]);
    assert.equal(data.growth.reduce((total: number, point: { customers: number }) => total + point.customers, 0), 4);

    const overview = await (await fetch(url + '/overview')).json();
    assert.equal(overview.data.lifecycle.reduce((total: number, row: { count: number }) => total + row.count, 0), 4);
    assert.deepEqual(overview.data.revenue, data.revenue);
    assert.deepEqual(overview.data.customers, []);
    assert.deepEqual(overview.data.offerings, []);
    const catalog = await (await fetch(url + '/offerings')).json();
    assert.equal(catalog.data.offerings.length, 4);
    assert.deepEqual(catalog.data.growth, []);
    assert.equal((await fetch(url + '/unsupported')).status, 404);

    database.exec("INSERT INTO workspaces (id, name) VALUES ('local', 'Local workspace')");
    const local = await (await fetch(url)).json();
    assert.equal(local.data.workspace.name, 'Local workspace');
    assert.deepEqual(local.data.customers, []);
    assert.deepEqual(local.data.revenue, []);
  } finally {
    try {
      if (server.listening) await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    } finally {
      database.close();
    }
  }
});
