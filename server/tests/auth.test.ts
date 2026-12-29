import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { CODE, PASSWORD, sampleData, startTestServer, type Client } from './helpers.ts';

let server: Awaited<ReturnType<typeof startTestServer>>;
let admin: Client;
before(async () => { server = await startTestServer(); admin = server.visitor(); });
after(() => server.close());

test('before the first account exists, everything is closed', async () => {
  assert.deepEqual((await admin.get('/session')).body, { state: 'setup' });
  for (const path of ['/data', '/users', '/backup', '/accounts', '/security-events', '/change']) assert.equal((await admin.get(path)).status, 401, path);
  assert.equal((await admin.save({ type: 'create', collection: 'suites', record: { id: 'x' } })).status, 401);
});

test('the first account needs the setup code and a good password', async () => {
  const input = { name: 'Ada Admin', email: 'ada@example.com', password: PASSWORD };
  assert.equal((await admin.request('POST', '/setup', input, { 'X-Setup-Code': '0000-0000' })).status, 403);
  assert.equal((await admin.request('POST', '/setup', input)).status, 403);
  for (const password of ['short', 'password12', 'aaaaaaaaaaaa', 'ada-admin-ada']) assert.equal((await server.setUp(admin, { password })).status, 400, password);
  assert.equal((await server.setUp(admin, { email: 'no-address' })).status, 400);
  const done = await admin.request('POST', '/setup', { ...input, data: sampleData(), userId: 'U-101' }, { 'X-Setup-Code': CODE });
  assert.equal(done.status, 201);
  assert.deepEqual(done.body.notes, []);
  assert.deepEqual((await admin.get('/session')).body, { state: 'ready', userId: 'U-101' });
  assert.equal((await server.setUp(server.visitor())).status, 409, 'only once');
});

test('the session cookie cannot be read by scripts or sent by other sites', async () => {
  const visitor = server.visitor();
  const res = await visitor.request('POST', '/session', { email: 'ADA@example.com', password: PASSWORD });
  assert.equal(res.status, 200);
  const [cookie] = res.headers.getSetCookie();
  assert.match(cookie ?? '', /HttpOnly/);
  assert.match(cookie ?? '', /SameSite=Strict/);
  const bad = await fetch(`${server.base}/reset`, { method: 'POST', headers: { Cookie: visitor.cookie } });
  assert.equal(bad.status, 403, 'a request without the header of the app');
});

test('no answer contains a password hash, and the token is not stored', async () => {
  const { body } = await admin.get('/data');
  const backup = await admin.get('/backup');
  assert.doesNotMatch(JSON.stringify([body, backup.body]), /scrypt|_hash|credential/i);
  const rows = await server.db.query<{ token_hash: string }>('SELECT token_hash FROM sessions');
  assert.ok(rows.length && rows.every((r) => !admin.cookie.includes(r.token_hash)));
});

test('a temporary password must be changed before anything else', async () => {
  const tess = server.visitor();
  assert.equal((await tess.request('POST', '/session', { email: 'tess@example.com', password: PASSWORD })).status, 401, 'no password yet');
  const { body } = await admin.request('POST', '/accounts/U-104/password');
  assert.match(body.password, /^[a-z2-9]{4}(-[a-z2-9]{4}){3}$/);
  assert.equal((await tess.request('POST', '/session', { email: 'tess@example.com', password: body.password })).status, 200);
  assert.equal((await tess.get('/session')).body.state, 'change-password');
  assert.equal((await tess.get('/data')).status, 403);
  assert.equal((await tess.request('POST', '/password', { current: 'wrong', next: PASSWORD })).status, 400);
  assert.equal((await tess.request('POST', '/password', { current: body.password, next: 'short' })).status, 400);
  assert.equal((await tess.request('POST', '/password', { current: body.password, next: PASSWORD })).status, 200);
  assert.equal((await tess.get('/data')).status, 200);
});

test('an expired temporary password does not work', async () => {
  const { body } = await admin.request('POST', '/accounts/U-105/password');
  await server.db.query("UPDATE credentials SET expires_at = now() - interval '1 minute' WHERE user_id = 'U-105'");
  assert.equal((await server.visitor().request('POST', '/session', { email: 'vera@example.com', password: body.password })).status, 401);
});

test('only people who manage users give out passwords, and not to someone who may do more', async () => {
  const tess = server.visitor();
  await tess.request('POST', '/session', { email: 'tess@example.com', password: PASSWORD });
  assert.equal((await tess.request('POST', '/accounts/U-105/password')).status, 403);
  assert.equal((await tess.get('/accounts')).status, 403);
  assert.equal((await tess.get('/security-events')).status, 403);
  const mona = await server.signInAs(admin, 'U-102', 'mona@example.com');
  assert.equal((await mona.request('POST', '/accounts/U-105/password')).status, 200);
  assert.equal((await mona.request('POST', '/accounts/U-101/password')).status, 403, 'an admin');
  assert.equal((await mona.request('POST', '/accounts/U-102/password')).status, 400, 'themselves');
  assert.equal((await admin.request('POST', '/accounts/U-999/password')).status, 404);
});

test('wrong passwords give one answer and lock the account for a while', async () => {
  const guess = (email: string, password = 'wrong') => server.visitor().request('POST', '/session', { email, password });
  const known = await guess('mona@example.com');
  const unknown = await guess('nobody@example.com');
  assert.deepEqual([known.status, known.body], [unknown.status, unknown.body]);
  for (let i = 0; i < 4; i += 1) await guess('mona@example.com');
  assert.equal((await guess('mona@example.com', PASSWORD)).status, 429, 'even with the right password');
  await server.db.query("UPDATE credentials SET locked_until = now() - interval '1 second' WHERE user_id = 'U-102'");
  assert.equal((await guess('mona@example.com', PASSWORD)).status, 200);
  const events = (await admin.get('/security-events')).body as { type: string }[];
  assert.ok(events.filter((e) => e.type === 'sign-in-failed').length >= 6);
});

test('a session ends by signing out, by a password change elsewhere, after a day and when the account is closed', async () => {
  const signIn = async () => { const c = server.visitor(); await c.request('POST', '/session', { email: 'mona@example.com', password: PASSWORD }); return c; };
  const [one, two, three] = [await signIn(), await signIn(), await signIn()];
  const kept = one.cookie;
  assert.equal((await one.request('DELETE', '/session')).status, 204);
  one.cookie = kept;
  assert.equal((await one.get('/data')).status, 401, 'the old cookie');

  assert.ok((await two.get('/sessions')).body.length >= 2);
  assert.equal((await two.request('POST', '/password', { current: PASSWORD, next: 'another long phrase' })).status, 200);
  assert.equal((await three.get('/data')).status, 401);
  assert.equal((await two.get('/data')).status, 200);

  await server.db.query("UPDATE sessions SET last_seen_at = now() - interval '25 hours' WHERE user_id = 'U-102'");
  assert.equal((await two.get('/data')).status, 401);

  const tess = server.visitor();
  await tess.request('POST', '/session', { email: 'tess@example.com', password: PASSWORD });
  const user = (await admin.get('/users/U-104')).body;
  assert.equal((await admin.save({ type: 'update', collection: 'users', record: { ...user, status: 'Inactive' } })).status, 200);
  assert.equal((await tess.get('/data')).status, 401);
  assert.equal((await server.visitor().request('POST', '/session', { email: 'tess@example.com', password: PASSWORD })).status, 401);
});

test('AI formatting needs an account once TestDeck is set up', async () => {
  assert.equal((await server.visitor().get('/ai/status')).status, 401);
  assert.equal((await admin.get('/ai/status')).status, 200);
});
