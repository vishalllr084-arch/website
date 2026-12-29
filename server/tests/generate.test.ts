import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, beforeEach, test } from 'node:test';
import { createAiApp } from '../aiOnly.ts';
import { caseReader, readCase, readRequest } from '../generate.js';

/** A stand-in for Ollama that answers with `answer`, a few characters at a time. */
let answer = '';
let asked: Record<string, any> = {}; // eslint-disable-line @typescript-eslint/no-explicit-any
let models: Record<string, unknown>[] = [];
let waitBeforeEnd = 0;
let upstreamClosed = false;
let ollama: Server;
let app: Server;
let base = '';

const listen = async (s: Server) => { s.listen(0, '127.0.0.1'); await new Promise((r) => s.once('listening', r)); return `http://127.0.0.1:${(s.address() as AddressInfo).port}`; };

before(async () => {
  ollama = createServer(async (req, res) => {
    if (req.url === '/api/tags') { res.end(JSON.stringify({ models })); return; }
    let body = '';
    for await (const part of req) body += part;
    asked = JSON.parse(body);
    res.on('close', () => { upstreamClosed = true; });
    for (let i = 0; i < answer.length; i += 7) res.write(`${JSON.stringify({ message: { content: answer.slice(i, i + 7) } })}\n`);
    if (waitBeforeEnd) await new Promise((r) => { setTimeout(r, waitBeforeEnd); });
    res.end(`${JSON.stringify({ message: { content: '' }, done: true })}\n`);
  });
  process.env.OLLAMA_URL = await listen(ollama);
  for (const k of ['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'AI_FORMATTING', 'AI_LOCAL_MODEL']) delete process.env[k];
  app = createServer(createAiApp());
  base = await listen(app);
});
after(() => { [ollama, app].forEach((s) => { s.closeAllConnections(); s.close(); }); });
beforeEach(() => { models = [{ name: 'tiny:1b' }]; waitBeforeEnd = 0; upstreamClosed = false; });

const example = (name: string, extra = {}) => ({ name, kind: 'negative', preconditions: '', testData: 'PIN 0000', importance: 'High', steps: [{ action: '1. Enter "0000" }', expected: 'The PIN is refused [once]' }], ...extra });
const input = { provider: 'local', requirement: 'The PIN has four digits. A wrong PIN is refused.', kinds: ['negative'], count: 3, module: 'Login', existing: ['Clock in'] };
const ask = async (body: unknown, headers: Record<string, string> = {}) => {
  const res = await fetch(`${base}/generate-cases`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-TestDeck': '1', ...headers }, body: JSON.stringify(body) });
  const text = await res.text();
  return { status: res.status, events: text.trim().split('\n').map((l) => JSON.parse(l)) };
};

test('finished test cases are read while the answer is still arriving, whatever their text contains', () => {
  const whole = JSON.stringify({ cases: [example('A "quoted" \\ name {'), example('B')], questions: ['x'] });
  for (const size of [1, 3, 1000]) {
    const read = caseReader();
    const found: { name: string }[] = [];
    for (let i = 0; i < whole.length; i += size) found.push(...read(whole.slice(i, i + size)));
    assert.deepEqual(found.map((c) => c.name), ['A "quoted" \\ name {', 'B']);
  }
});

test('incomplete test cases are dropped and unknown values replaced', () => {
  assert.equal(readCase({ name: '', steps: [{ action: 'x' }] }, ['positive']), null);
  assert.equal(readCase({ name: 'No steps', steps: [] }, ['positive']), null);
  const c = readCase({ name: ' Two  words ', kind: 'odd', importance: 'Huge', steps: [{ action: 'Step 2: Save', expected: 5 }] }, ['error']);
  assert.deepEqual([c?.name, c?.kind, c?.importance, c?.priority, c?.steps], ['Two words', 'error', 'Medium', 'P2', [{ action: 'Save', expected: '' }]]);
});

test('a request is checked, and only known fields go on', () => {
  assert.throws(() => readRequest({ ...input, requirement: 'short' }), /at least 20/);
  assert.throws(() => readRequest({ ...input, requirement: 'x'.repeat(7000) }), /too long/);
  assert.throws(() => readRequest({ ...input, kinds: ['other'] }), /kind/);
  assert.throws(() => readRequest({ ...input, count: 11 }), /1 to 10/);
  assert.equal('secret' in readRequest({ ...input, secret: 'x' }), false);
});

test('the local model answers with one test case after the other', async () => {
  answer = JSON.stringify({ cases: [example('A'), example('B'), example('C'), example('D')] });
  const { status, events } = await ask(input);
  assert.equal(status, 200);
  assert.deepEqual(events.filter((e) => e.type === 'cases').flatMap((e) => e.cases.map((c: { name: string }) => c.name)), ['A', 'B', 'C']); // not more than asked for
  assert.equal(events.at(-1).type, 'done');
  assert.equal(events.at(-1).model, 'tiny:1b');
  assert.match(asked.messages[0].content, /four digits/);
  assert.match(asked.messages[0].content, /Clock in/);
});

test('a model that runs in a cloud is not offered as local', async () => {
  models = [{ name: 'big:cloud' }, { name: 'other', remote_host: 'https://ollama.com' }, { name: 'nomic-embed-text' }];
  const status = await (await fetch(`${base}/status`)).json() as { local: unknown; claude: unknown; available: boolean };
  assert.deepEqual([status.local, status.claude, status.available], [null, null, false]);
  assert.match((await ask(input)).events.at(-1).error, /no model/);
});

test('Claude is refused while it is not set up', async () => {
  const { status, events } = await ask({ ...input, provider: 'claude' });
  assert.equal(status, 503);
  assert.match(events[0].error, /not set up/);
});

test('other websites and other computers are refused', async () => {
  assert.equal((await ask(input, { 'X-TestDeck': '' })).status, 403);
  const { request } = await import('node:http');
  const status = await new Promise((resolve) => { request(`${base}/status`, { headers: { Host: 'evil.example' } }, (r) => { r.resume(); resolve(r.statusCode); }).end(); });
  assert.equal(status, 403);
});

test('one at a time, and stopping frees the model', async () => {
  answer = JSON.stringify({ cases: [example('A')] });
  waitBeforeEnd = 4000;
  const stop = new AbortController();
  const first = await fetch(`${base}/generate-cases`, { method: 'POST', signal: stop.signal, headers: { 'Content-Type': 'application/json', 'X-TestDeck': '1' }, body: JSON.stringify(input) });
  await first.body?.getReader().read();
  await new Promise((r) => { setTimeout(r, 100); });
  assert.match((await ask(input)).events.at(-1).error, /already writing/);
  stop.abort();
  await new Promise((r) => { setTimeout(r, 300); });
  assert.equal(upstreamClosed, true);
  waitBeforeEnd = 0;
  assert.equal((await ask(input)).events.at(-1).type, 'done');
});
