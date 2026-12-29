import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import type { Row } from '../schema.ts';
import { NOW, sampleData, startTestServer, type Client } from './helpers.ts';

/** What each role can do by sending requests directly, without the app. */
let server: Awaited<ReturnType<typeof startTestServer>>;
let admin: Client; let mona: Client; let lena: Client; let tess: Client; let vera: Client;
const get = async (c: Client, collection: string, id: string): Promise<Row> => (await c.get(`/${collection}/${id}`)).body;
const denied = async (c: Client, what: string, ...ops: Parameters<Client['save']>) => assert.equal((await c.save(...ops)).status, 403, what);
const allowed = async (c: Client, what: string, ...ops: Parameters<Client['save']>) => { const r = await c.save(...ops); assert.equal(r.status, 200, `${what}: ${JSON.stringify(r.body)}`); };

before(async () => {
  server = await startTestServer();
  admin = server.visitor();
  await server.setUp(admin, { data: sampleData(), userId: 'U-101' });
  mona = await server.signInAs(admin, 'U-102', 'mona@example.com');
  lena = await server.signInAs(admin, 'U-103', 'lena@example.com');
  tess = await server.signInAs(admin, 'U-104', 'tess@example.com');
  vera = await server.signInAs(admin, 'U-105', 'vera@example.com');
});
after(() => server.close());

test('people see their own projects and notifications only', async () => {
  const ids = (body: { collections: Record<string, Row[]> }, c: string) => (body.collections[c] ?? []).map((r) => r.id);
  const { body } = await tess.get('/data');
  assert.deepEqual(ids(body, 'projects'), ['PRJ-101']);
  assert.deepEqual(ids(body, 'testCases'), ['TC-101']);
  assert.deepEqual(ids(body, 'comments'), ['c1']);
  assert.deepEqual(ids(body, 'notifications'), ['n1']);
  assert.deepEqual(ids(body, 'activity'), []);
  assert.equal((await tess.get('/testCases/TC-102')).status, 404);
  const all = (await mona.get('/data')).body;
  assert.deepEqual(ids(all, 'projects'), ['PRJ-101', 'PRJ-102'], 'QA managers see every project');
  assert.equal((await tess.get('/backup')).status, 403);
  assert.equal((await mona.request('POST', '/reset')).status, 403);
  assert.equal((await mona.request('PUT', '/backup', sampleData())).status, 403);
  assert.equal((await tess.get('/credentials')).status, 404, 'not a collection');
  assert.equal((await tess.get('/constructor')).status, 404);
});

test('nothing can be written into a project of someone else', async () => {
  const secret = await get(admin, 'testCases', 'TC-102');
  await denied(tess, 'edit', { type: 'update', collection: 'testCases', record: { ...secret, name: 'Mine' } });
  await denied(tess, 'move in', { type: 'update', collection: 'testCases', record: { ...await get(tess, 'testCases', 'TC-101'), projectId: 'PRJ-102' } });
  await denied(tess, 'create', { type: 'create', collection: 'testCases', record: { ...secret, id: 'TC-900', createdBy: 'U-104' } });
  await denied(tess, 'comment', { type: 'create', collection: 'comments', record: { id: 'c9', entity: 'testCase', entityId: 'TC-102', userId: 'U-104', text: 'x' } });
  await denied(lena, 'delete', { type: 'remove', collection: 'testCases', id: 'TC-102' });
  await denied(tess, 'join', { type: 'update', collection: 'projects', record: { ...await get(admin, 'projects', 'PRJ-102'), memberIds: ['U-101', 'U-104'] } });
});

test('a viewer changes nothing', async () => {
  const c = await get(vera, 'testCases', 'TC-101');
  await denied(vera, 'case', { type: 'update', collection: 'testCases', record: { ...c, name: 'x' } });
  await denied(vera, 'status', { type: 'update', collection: 'testCases', record: { ...c, status: 'Pass' } });
  await denied(vera, 'defect', { type: 'update', collection: 'defects', record: { ...await get(vera, 'defects', 'BUG-101'), title: 'x' } });
  await denied(vera, 'comment', { type: 'create', collection: 'comments', record: { id: 'c9', entity: 'testCase', entityId: 'TC-101', userId: 'U-105', text: 'x' } });
  await denied(vera, 'suite', { type: 'remove', collection: 'suites', id: 'TS-101' });
});

test('nobody raises their own rights', async () => {
  const self = await get(tess, 'users', 'U-104');
  await denied(tess, 'own role', { type: 'update', collection: 'users', record: { ...self, role: 'Admin' } });
  await denied(mona, 'make an admin', { type: 'update', collection: 'users', record: { ...self, role: 'Admin' } });
  await denied(mona, 'change an admin', { type: 'update', collection: 'users', record: { ...await get(mona, 'users', 'U-101'), email: 'mona2@example.com' } });
  await denied(mona, 'change a role', { type: 'update', collection: 'roles', record: { ...await get(mona, 'roles', 'QA Manager'), permissions: ['settings.manage'] } });
  await denied(admin, 'the Admin role', { type: 'update', collection: 'roles', record: { id: 'Admin', permissions: [] } });
  await allowed(admin, 'a role that manages settings', { type: 'create', collection: 'roles', record: { id: 'Settings only', permissions: ['settings.manage'], allProjects: false } });
  await denied(mona, 'give a role that may do more', { type: 'update', collection: 'users', record: { ...self, role: 'Settings only' } });
  await allowed(mona, 'ordinary change', { type: 'update', collection: 'users', record: { ...self, name: 'Tess T' } });
  const inUse = await admin.save({ type: 'create', collection: 'roles', record: { id: 'Temp', permissions: [] } }, { type: 'update', collection: 'users', record: { ...await get(admin, 'users', 'U-105'), role: 'Temp' } });
  assert.equal(inUse.status, 200);
  assert.equal((await admin.save({ type: 'remove', collection: 'roles', id: 'Temp' })).status, 409, 'someone has this role');
  await allowed(admin, 'back to Viewer', { type: 'update', collection: 'users', record: { ...await get(admin, 'users', 'U-105'), role: 'Viewer' } });
  await allowed(admin, 'unused role', { type: 'remove', collection: 'roles', id: 'Temp' });
});

test('the last admin who can sign in stays', async () => {
  const ada = await get(admin, 'users', 'U-101');
  await allowed(admin, 'a second admin', { type: 'update', collection: 'users', record: { ...await get(admin, 'users', 'U-103'), role: 'Admin' } });
  await allowed(admin, 'and back', { type: 'update', collection: 'users', record: { ...await get(admin, 'users', 'U-103'), role: 'QA Lead' } });
  assert.equal((await admin.save({ type: 'update', collection: 'users', record: { ...ada, role: 'Viewer' } })).status, 409);
  assert.equal((await admin.save({ type: 'update', collection: 'users', record: { ...ada, status: 'Inactive' } })).status, 409);
  await denied(admin, 'users are never deleted', { type: 'remove', collection: 'users', id: 'U-105' });
});

test('a tester records results, and cannot change the test or the past', async () => {
  const run = await get(tess, 'runs', 'RUN-101');
  const testCase = await get(tess, 'testCases', 'TC-101');
  const cycle = await get(tess, 'cycles', 'CY-101');
  const entry = { id: 'RUN-101-0', status: 'Fail', stepResults: [{ stepId: 's1', actual: 'Crash', status: 'Fail' }], comment: '', attachments: [], environment: 'QA', by: 'U-104', at: NOW };
  const failed = { ...run, status: 'Fail', stepResults: entry.stepResults, executedBy: 'U-104', executedAt: NOW, history: [entry] };
  await denied(vera, 'viewer', { type: 'update', collection: 'runs', record: failed });
  assert.equal((await tess.save({ type: 'update', collection: 'runs', record: { ...failed, history: [{ ...entry, by: 'U-103' }] } })).status, 409, 'in the name of someone else');
  await allowed(
    tess, 'result', { type: 'update', collection: 'runs', record: failed }, { type: 'update', collection: 'cycles', record: { ...cycle, status: 'In Progress' } },
    { type: 'update', collection: 'testCases', record: { ...testCase, status: 'Fail', steps: (testCase.steps as Row[]).map((s) => ({ ...s, actual: 'Crash', actualFrom: 'run' })) } },
  );
  const past = async (history: unknown[], status = 'Pass') => (await tess.save({ type: 'update', collection: 'runs', record: { ...failed, status, history } })).status;
  assert.equal(await past([]), 409, 'remove');
  assert.equal(await past([{ ...entry, status: 'Pass' }]), 409, 'change');
  assert.equal((await admin.save({ type: 'update', collection: 'runs', record: { ...failed, history: [] } })).status, 409, 'not even an admin');
  assert.equal(await past([{ ...entry, stepResults: [{ ...entry.stepResults[0], actual: 'Crash on save' }], editedBy: 'U-104', editedAt: NOW }], 'Fail'), 200, 'the text of an actual result can be corrected');
  assert.equal(await past([{ ...entry, stepResults: [{ ...entry.stepResults[0], actual: 'Crash on save' }], editedBy: 'U-104', editedAt: NOW }, { ...entry, id: 'RUN-101-1', status: 'Pass' }]), 200, 'a second result');
  assert.equal((await server.db.query("SELECT status FROM test_results WHERE parent_id = 'RUN-101' ORDER BY position")).map((r) => r.status).join(), 'Fail,Pass');
  await denied(tess, 'give the test away', { type: 'update', collection: 'runs', record: { ...await get(tess, 'runs', 'RUN-101'), assignedTo: 'U-103' } });
  await denied(tess, 'delete the cycle', { type: 'remove', collection: 'cycles', id: 'CY-101' });
});

test('a role that only executes cannot edit test cases', async () => {
  await allowed(admin, 'role', { type: 'create', collection: 'roles', record: { id: 'Runner', permissions: ['execution.run'] } }, { type: 'update', collection: 'users', record: { ...await get(admin, 'users', 'U-105'), role: 'Runner' } });
  const c = await get(vera, 'testCases', 'TC-101');
  await allowed(vera, 'status', { type: 'update', collection: 'testCases', record: { ...c, status: 'Pass' } });
  await denied(vera, 'name', { type: 'update', collection: 'testCases', record: { ...c, name: 'x' } });
  await denied(vera, 'expected result', { type: 'update', collection: 'testCases', record: { ...c, steps: (c.steps as Row[]).map((s) => ({ ...s, expected: 'x' })) } });
  await denied(vera, 'add to a planned cycle', { type: 'create', collection: 'runs', record: { ...await get(vera, 'runs', 'RUN-101'), id: 'RUN-900', history: [] } });
  await allowed(admin, 'back', { type: 'update', collection: 'users', record: { ...await get(admin, 'users', 'U-105'), role: 'Viewer' } });
});

test('defects follow their workflow and keep their history', async () => {
  const d = await get(tess, 'defects', 'BUG-101');
  const move = (status: string, history = [...d.history as Row[], { status, at: NOW, by: 'U-104' }]) => tess.save({ type: 'update', collection: 'defects', record: { ...d, status, history } });
  assert.equal((await move('Closed')).status, 409, 'New to Closed');
  assert.equal((await move('Open', [])).status, 409, 'without its history');
  assert.equal((await move('Open')).status, 200);
  await denied(tess, 'delete', { type: 'remove', collection: 'defects', id: 'BUG-101' });
  await denied(tess, 'another reporter', { type: 'update', collection: 'defects', record: { ...await get(tess, 'defects', 'BUG-101'), reportedBy: 'U-103' } });
});

test('comments, notifications and the audit log belong to their person', async () => {
  await denied(tess, 'comment of someone else', { type: 'remove', collection: 'comments', id: 'c1' });
  await denied(tess, 'comment in another name', { type: 'create', collection: 'comments', record: { id: 'c8', entity: 'testCase', entityId: 'TC-101', userId: 'U-103', text: 'x' } });
  await denied(tess, 'notification of someone else', { type: 'remove', collection: 'notifications', id: 'n2' });
  await allowed(tess, 'own notification', { type: 'update', collection: 'notifications', record: { ...await get(tess, 'notifications', 'n1'), read: true } });
  await denied(tess, 'log in another name', { type: 'create', collection: 'activity', record: { id: 'a8', userId: 'U-101', action: 'deleted', entity: 'project', entityId: 'x', label: '', projectId: null } });
  await allowed(tess, 'log', { type: 'create', collection: 'activity', record: { id: 'a9', userId: 'U-104', action: 'updated', entity: 'testCase', entityId: 'TC-101', label: '', projectId: 'PRJ-101', at: '1999-01-01T00:00:00.000Z' } });
  assert.notEqual((await get(tess, 'activity', 'a9')).at, '1999-01-01T00:00:00.000Z', 'the time comes from the server');
  await denied(admin, 'erase the log', { type: 'remove', collection: 'activity', id: 'a9' });
});

test('deleting needs the right for it, and takes along what belongs to it', async () => {
  await denied(tess, 'test case', { type: 'remove', collection: 'testCases', id: 'TC-101' });
  await denied(lena, 'project', { type: 'remove', collection: 'projects', id: 'PRJ-101' });
  await denied(mona, 'a comment on a test case that stays', { type: 'remove', collection: 'comments', id: 'c1' }, { type: 'remove', collection: 'suites', id: 'TS-101' });
  const done = await mona.save({ type: 'remove', collection: 'projects', id: 'PRJ-101' });
  assert.equal(done.status, 200);
  for (const table of ['suites', 'test_runs', 'test_results', 'test_cycles', 'defects', 'defect_history']) assert.equal((await server.db.query(`SELECT 1 FROM ${table}`)).length, 0, table);
  assert.equal((await server.db.query('SELECT 1 FROM test_cases')).length, 1);
});
