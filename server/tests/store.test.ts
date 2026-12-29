import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { openDb } from '../db.ts';
import type { Data, Row } from '../schema.ts';
import { sampleData, startTestServer, type Client } from './helpers.ts';

let server: Awaited<ReturnType<typeof startTestServer>>;
let admin: Client;
before(async () => { server = await startTestServer(); admin = server.visitor(); });
after(() => server.close());
const get = async (collection: string, id: string): Promise<Row> => (await admin.get(`/${collection}/${id}`)).body;

test('data from a browser arrives complete, and broken links are repaired', async () => {
  const data = sampleData();
  const [first] = data.runs ?? [];
  data.runs?.push({ ...first, id: 'RUN-102', cycleId: 'CY-gone' } as Row);
  (data.testCases?.[1] as Row).suiteId = 'TS-gone';
  (data.testCases?.[1] as Row).note = 'Ünïcode “quotes” \\u0041 \n line';
  data.importMappings = [];
  delete data.imports; // an older backup
  const done = await server.setUp(admin, { data, userId: 'U-101', name: 'Ada' });
  assert.equal(done.status, 201);
  assert.deepEqual(done.body.notes, ['1 test in a cycle was left out, because what it belongs to was deleted.']);
  const { collections } = (await admin.get('/data')).body as { collections: Data };
  (data.testCases?.[1] as Row).suiteId = null;
  for (const c of ['projects', 'suites', 'testCases', 'cycles', 'defects', 'comments', 'activity', 'users'] as const) assert.deepEqual(collections[c]?.map((r) => ({ ...r })), c === 'users' ? data[c]?.map((u) => (u.id === 'U-101' ? { ...u, name: 'Ada', email: 'ada@example.com' } : u)) : data[c], c);
  // The app compares steps as text, so the order of their fields must survive.
  assert.equal(JSON.stringify(collections.testCases?.[0]?.steps), JSON.stringify(data.testCases?.[0]?.steps));
  assert.equal(collections.meta?.find((m) => m.id === 'counters')?.runs, 101, 'counters are never behind the IDs in use');
});

test('a list of changes is saved completely or not at all', async () => {
  const suite = { projectId: 'PRJ-101', name: 'New suite' };
  const before = (await admin.get('/change')).body.change;
  const res = await admin.save({ type: 'create', collection: 'suites', record: { ...suite, id: 'TS-201' } }, { type: 'create', collection: 'suites', record: { ...suite, id: 'TS-202', ownerId: 'U-999' } });
  assert.equal(res.status, 409, 'the owner does not exist');
  assert.equal((await admin.get('/suites/TS-201')).status, 404);
  assert.equal((await admin.get('/change')).body.change, before);
});

test('someone who has not seen the last version cannot overwrite it', async () => {
  const { body } = await admin.get('/data');
  const index = body.collections.testCases.findIndex((c: Row) => c.id === 'TC-101');
  const record = body.collections.testCases[index];
  const rev = body.revs.testCases[index];
  const first = await admin.save({ type: 'update', collection: 'testCases', rev, record: { ...record, name: 'First' } });
  assert.equal(first.status, 200);
  const second = await admin.save({ type: 'update', collection: 'testCases', rev, record: { ...record, name: 'Second' } });
  assert.deepEqual([second.status, second.body.code], [409, 'conflict']);
  assert.equal((await get('testCases', 'TC-101')).name, 'First');
  assert.equal((await admin.save({ type: 'update', collection: 'testCases', rev: first.body.change, record: { ...record, name: 'Third' } })).status, 200);
});

test('saves at the same moment run one after another', async () => {
  const counters = await get('meta', 'counters');
  const results = await Promise.all(Array.from({ length: 12 }, (_, i) => admin.save(
    { type: 'create', collection: 'suites', record: { id: `TS-3${i % 6}`, projectId: 'PRJ-101', name: `Suite ${i}` } },
    { type: 'update', collection: 'meta', record: { ...counters, suites: 300 + (i % 6) } },
  )));
  assert.equal(results.filter((r) => r.status === 200).length, 6);
  assert.ok(results.filter((r) => r.status !== 200).every((r) => r.status === 409 && r.body.code === 'id-taken'));
  assert.equal((await get('meta', 'counters')).suites, 305, 'the highest number wins');
  assert.equal((await get('meta', 'counters')).testCases, 102, 'the others stay');
});

test('links to a deleted record are emptied, even if the app did not do it', async () => {
  const res = await admin.save({ type: 'remove', collection: 'suites', id: 'TS-101' });
  assert.deepEqual([res.status, res.body.refresh], [200, true]);
  assert.equal((await get('testCases', 'TC-101')).suiteId, null);
  assert.equal(((await get('testCases', 'TC-101')).steps as unknown[]).length, 2);
  assert.equal((await admin.save({ type: 'remove', collection: 'testCases', id: 'TC-101' })).status, 200);
  const defect = await get('defects', 'BUG-101');
  assert.deepEqual([defect.caseId, defect.runId, (defect.history as unknown[]).length], [null, null, 1]);
});

test('invalid input is refused with a reason', async () => {
  const c = await get('testCases', 'TC-102');
  const attachment = { id: 'f', name: 'x', type: 'text/html', size: 1, dataUrl: 'javascript:alert(1)' };
  const bad: [string, Row, string?][] = [
    ['empty name', { ...c, name: ' ' }], ['unknown status', { ...c, status: 'Great' }], ['steps that are no list', { ...c, steps: 'x' } as Row], ['script as attachment', { ...c, attachments: [attachment] }],
  ];
  for (const [what, record] of bad) assert.equal((await admin.save({ type: 'update', collection: 'testCases', record })).status, 400, what);
  assert.equal((await admin.save({ type: 'create', collection: 'notifications', record: { id: 'n9', userId: 'U-101', title: 'x', link: '//evil.example', read: false } })).status, 400);
  assert.equal((await admin.save({ type: 'create', collection: 'suites', record: { id: "x'; DROP TABLE users; --", projectId: 'PRJ-101', name: 'x' } })).status, 400);
  assert.equal((await admin.request('POST', '/batch', { ops: [{ type: 'create', collection: 'credentials', id: 'x', record: { id: 'x' } }] })).status, 400);
  assert.equal((await admin.request('POST', '/batch', { ops: 'x' })).status, 400);
  assert.equal((await admin.get("/testCases/x'%20OR%201=1")).status, 404);
  assert.equal((await admin.save({ type: 'update', collection: 'users', record: { ...await get('users', 'U-105'), email: 'MONA@example.com' } })).status, 409, 'an email address that is taken');
});

test('a single record can be saved with its revision', async () => {
  const found = await admin.get('/testCases/TC-102');
  const etag = found.headers.get('etag') ?? '';
  assert.equal((await admin.request('PUT', '/testCases/TC-102', { ...found.body, name: 'By another program' }, { 'If-Match': etag })).status, 200);
  assert.equal((await admin.request('PUT', '/testCases/TC-102', found.body, { 'If-Match': etag })).status, 409);
});

test('restoring a backup keeps everyone signed in who is still in it', async () => {
  const mona = await server.signInAs(admin, 'U-102', 'mona@example.com');
  const tess = await server.signInAs(admin, 'U-104', 'tess@example.com');
  const backup = (await admin.get('/backup')).body as Data;
  assert.ok(backup.notifications?.some((n) => n.userId !== 'U-101'), 'a backup has the records of everyone');
  // In the backup Mona has another ID, Tess does not exist and Ada was never added.
  const users = (backup.users ?? []).filter((u) => !['U-101', 'U-104'].includes(u.id)).map((u) => (u.id === 'U-102' ? { ...u, id: 'U-150' } : u));
  const res = await admin.request('PUT', '/backup', { ...backup, users, projects: (backup.projects ?? []).map((p) => ({ ...p, leadId: 'U-150' })) });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  const me = (await admin.get('/session')).body;
  assert.equal(me.state, 'ready');
  assert.deepEqual(await get('users', me.userId).then((u) => [u.email, u.role]), ['ada@example.com', 'Admin']);
  assert.equal((await mona.get('/session')).body.userId, 'U-150');
  assert.equal((await tess.get('/data')).status, 401);
  assert.equal((await admin.request('PUT', '/backup', { testCases: [] })).status, 400);
  assert.equal((await admin.get('/testCases/TC-102')).status, 200, 'a refused backup changes nothing');
});

test('deleting all data keeps the admin who did it', async () => {
  assert.equal((await admin.request('POST', '/reset')).status, 200);
  const { body } = await admin.get('/data');
  assert.deepEqual(body.collections.users.map((u: Row) => u.email), ['ada@example.com']);
  assert.equal(body.collections.testCases.length, 0);
  assert.ok(body.collections.meta.find((m: Row) => m.id === 'settings').modules);
});

test('the built-in database keeps its data after a crash and opens once', { skip: !!process.env.TEST_DATABASE_URL }, async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'testdeck-'));
  const folder = path.join(dir, 'database');
  const one = await openDb({ dir: folder });
  await one.query("INSERT INTO app_meta (id, data, rev) VALUES ('x', '{}', 1)");
  await one.close();
  const two = await openDb({ dir: folder });
  assert.equal((await two.query('SELECT 1 FROM app_meta')).length, 1);
  assert.equal((await two.query('SELECT 1 FROM schema_migrations')).length, 1, 'migrations run once');
  await two.close();
  await rm(dir, { recursive: true, force: true });
});
