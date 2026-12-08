/**
 * datasets: paste a MongoDB connection string, browse it, and import several
 * collections at once, over real HTTP with a separate in-memory source.
 */
import test, { before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { MongoClient } from 'mongodb';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { startMongo, stopMongo, resetMongo } from '../helpers/mongo.js';
import { startHttp, stopHttp, api } from '../helpers/http.js';
import { entitleTenant } from '../helpers/billing.js';
import { onboardTenant } from '../platform-config/helpers.js';
import rbacCache from '../../src/services/rbac.cache.service.js';
import * as cacheService from '../../src/services/cache.service.js';
import connectorService from '../../src/services/connector.service.js';
import { connectorQueue } from '../../src/queues/connector.queue.js';
import { Connector } from '../../src/models/Connector.js';
import { ConnectorRow } from '../../src/models/ConnectorRow.js';

let source;
let captured = [];
const post = (path, headers, body) => api(`/api/v1/connectors${path}`, { method: 'POST', headers, body });

before(async () => {
  await startMongo();
  await startHttp();
  connectorQueue.getQueue().consume((job) => { captured.push(job); });
  source = await MongoMemoryServer.create();
  const client = await new MongoClient(source.getUri()).connect();
  const db = client.db('shop');
  await db.collection('orders').insertMany([{ total: 10, region: 'EU' }, { total: 5, region: 'US' }]);
  await db.collection('customers').insertMany([{ name: 'A' }, { name: 'B' }, { name: 'C' }]);
  await client.close();
});
beforeEach(async () => {
  await resetMongo();
  await rbacCache.clearAll();
  await cacheService.flushAll();
  captured = [];
});
after(async () => { await source?.stop(); await stopHttp(); await stopMongo(); });

async function workspace(plan) {
  const t = await onboardTenant();
  await entitleTenant(t.tenantId, plan);
  return t;
}

test('discover lists a source without storing it, then import creates one dataset per collection', async () => {
  const t = await workspace();
  const uri = source.getUri();
  const found = await post('/mongodb/discover', t.headers, { uri });
  assert.equal(found.status, 200, JSON.stringify(found.json));
  assert.deepEqual(found.json.data.databases, ['shop']);
  assert.equal(found.json.data.database, 'shop');
  assert.deepEqual(found.json.data.collections.map((c) => c.name), ['customers', 'orders']);
  assert.equal(await Connector.countDocuments({ tenantId: t.tenantId }), 0);

  const body = { uri, database: 'shop', collections: ['orders', 'customers', 'orders'] };
  const res = await post('/mongodb/import', t.headers, body);
  assert.equal(res.status, 202, JSON.stringify(res.json));
  assert.deepEqual(res.json.data.created.map((c) => c.connector.name), ['orders', 'customers']);
  assert.deepEqual(res.json.data.failed, []);
  assert.ok(!JSON.stringify(res.json).includes(uri), 'the connection string is never returned');

  assert.equal(captured.length, 2);
  for (const job of captured.splice(0)) await connectorService.processSyncMessage(job);
  for (const [i, rows] of [[0, 2], [1, 3]]) {
    const connectorId = String(res.json.data.created[i].connector._id);
    assert.equal(await ConnectorRow.countDocuments({ tenantId: t.tenantId, connectorId }), rows);
  }

  // Importing again keeps names unique, and the list can be searched by name.
  const again = await post('/mongodb/import', t.headers, { ...body, collections: ['orders'] });
  assert.equal(again.json.data.created[0].connector.name, 'orders (shop)');
  const search = await api('/api/v1/connectors?search=ORDERS%20(', { headers: t.headers });
  assert.deepEqual(search.json.data.map((c) => c.name), ['orders (shop)']);
});

test('a plan limit is reported per collection and the rest still import', async () => {
  const t = await workspace('free');
  const collections = Array.from({ length: 12 }, (_, i) => `c${i}`);
  const res = await post('/mongodb/import', t.headers, { uri: source.getUri(), database: 'shop', collections });
  assert.equal(res.status, 202, JSON.stringify(res.json));
  const { created, failed } = res.json.data;
  assert.ok(created.length > 0 && failed.length > 0, JSON.stringify({ created: created.length, failed }));
  assert.equal(created.length + failed.length, 12);
  assert.equal(failed[0].code, 'QUOTA_EXCEEDED');
  assert.equal(await Connector.countDocuments({ tenantId: t.tenantId }), created.length);
});

test('bad input is refused before anything is created', async () => {
  const t = await workspace();
  const uri = source.getUri();
  for (const body of [
    { uri: 'postgres://x/y', database: 'shop', collections: ['orders'] },
    { uri, database: 'a/b', collections: ['orders'] },
    { uri, database: 'shop', collections: [] },
    { uri, database: 'shop', collections: [{ $ne: null }] },
    { uri, database: 'shop', collections: ['system.users'] },
  ]) {
    const res = await post('/mongodb/import', t.headers, body);
    assert.ok(res.status >= 400 && res.status < 500, `${res.status} ${JSON.stringify(res.json)}`);
  }
  assert.equal((await post('/mongodb/discover', t.headers, {})).status >= 400, true);
  assert.equal((await post('/mongodb/discover', {}, { uri })).status, 401);
  assert.equal(await Connector.countDocuments({}), 0);
});

test('the profile names the workspace', async () => {
  const t = await workspace();
  const me = await api('/api/v1/users/me', { headers: t.headers });
  assert.equal(me.status, 200);
  assert.match(me.json.data.tenant.name, /^Cfg /);
  assert.ok(me.json.data.tenant.slug);
});
