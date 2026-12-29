import type { AddressInfo } from 'node:net';
import { buildSeed } from '../../src/data/seed.js';
import { createApp } from '../app.ts';
import { openDb, type Db } from '../db.ts';
import type { Data, Op, Row } from '../schema.ts';

/** A server of its own for each test file. In memory, or in the database TEST_DATABASE_URL, which is emptied first. */
export const CODE = '1234-5678';
export const PASSWORD = 'correct horse battery';

export interface Reply<T = any> { status: number; body: T; headers: Headers } // eslint-disable-line @typescript-eslint/no-explicit-any
export interface Client {
  cookie: string;
  request(method: string, path: string, body?: unknown, headers?: Record<string, string>): Promise<Reply>;
  get(path: string): Promise<Reply>;
  save(...ops: Partial<Op>[]): Promise<Reply>;
}

export async function startTestServer() {
  const url = process.env.TEST_DATABASE_URL ?? '';
  if (url) {
    const { default: pg } = await import('pg');
    const client = new pg.Client({ connectionString: url });
    await client.connect();
    await client.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public');
    await client.end();
  }
  const db: Db = await openDb({ url });
  const server = createApp(db, { setupCode: CODE }).listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;

  /** A browser: it keeps its cookie. */
  const visitor = (): Client => ({
    cookie: '',
    async request(method, path, body, headers = {}) {
      const res = await fetch(base + path, {
        method, headers: { 'X-TestDeck': '1', ...(body !== undefined && { 'Content-Type': 'application/json' }), ...(this.cookie && { Cookie: this.cookie }), ...headers }, ...(body !== undefined && { body: JSON.stringify(body) }),
      });
      const [set] = res.headers.getSetCookie();
      if (set) this.cookie = set.split(';')[0]?.replace(/^testdeck_session=$/, '') ?? '';
      const text = await res.text();
      return { status: res.status, body: text ? JSON.parse(text) : null, headers: res.headers };
    },
    get(path) { return this.request('GET', path); },
    save(...ops) { return this.request('POST', '/batch', { ops: ops.map((o) => ({ id: o.record?.id, ...o })) }); },
  });

  const setUp = async (client: Client, extra: Record<string, unknown> = {}) => client.request('POST', '/setup', { name: 'Ada Admin', email: 'ada@example.com', password: PASSWORD, ...extra }, { 'X-Setup-Code': CODE });

  /** Gives a person from the data a password and signs them in. */
  const signInAs = async (admin: Client, userId: string, email: string) => {
    const client = visitor();
    const { body } = await admin.request('POST', `/accounts/${userId}/password`);
    await client.request('POST', '/session', { email, password: body.password });
    const changed = await client.request('POST', '/password', { current: body.password, next: PASSWORD });
    if (changed.status !== 200) throw new Error(JSON.stringify(changed.body));
    return client;
  };

  return { db, visitor, setUp, signInAs, base, close: async () => { server.closeAllConnections(); server.close(); await db.close(); } };
}

export const NOW = '2026-01-01T10:00:00.000Z';
const user = (id: string, name: string, role: string): Row => ({ id, name, email: `${name.toLowerCase()}@example.com`, role, status: 'Active', createdAt: NOW });

/** Two projects. Tess, Lena and Vera are members of the first one only. */
export function sampleData(): Data {
  const seed = buildSeed() as Data;
  const project = (id: string, name: string, memberIds: string[]): Row => ({ id, name, leadId: 'U-101', memberIds, status: 'Active', environments: [{ name: 'QA' }] });
  const testCase = (id: string, projectId: string): Row => ({
    id, projectId, suiteId: null, name: `Case ${id}`, module: 'Login', status: 'Not Executed', assignedTo: null, version: 1, createdBy: 'U-101', createdAt: NOW, updatedAt: NOW, attachments: [],
    steps: [{ id: 's1', action: 'Open', expected: 'Opens', actual: '' }, { id: 's2', expected: 'Closes', actual: '', action: 'Close' }],
  });
  return {
    ...seed,
    users: [user('U-101', 'Ada', 'Admin'), user('U-102', 'Mona', 'QA Manager'), user('U-103', 'Lena', 'QA Lead'), user('U-104', 'Tess', 'QA Engineer'), user('U-105', 'Vera', 'Viewer')],
    meta: (seed.meta ?? []).map((m) => (m.id === 'counters' ? { id: 'counters', users: 105, testCases: 102 } : m)),
    projects: [project('PRJ-101', 'Shop', ['U-101', 'U-103', 'U-104', 'U-105']), project('PRJ-102', 'Secret', ['U-101'])],
    suites: [{ id: 'TS-101', projectId: 'PRJ-101', name: 'Smoke', module: 'Login' }],
    testCases: [{ ...testCase('TC-101', 'PRJ-101'), suiteId: 'TS-101' }, testCase('TC-102', 'PRJ-102')],
    cycles: [{ id: 'CY-101', projectId: 'PRJ-101', name: 'Release 1', status: 'Planned', environment: 'QA', createdBy: 'U-101', createdAt: NOW }],
    runs: [{ id: 'RUN-101', projectId: 'PRJ-101', cycleId: 'CY-101', caseId: 'TC-101', assignedTo: 'U-104', status: 'Not Executed', stepResults: [], comment: '', executedBy: null, executedAt: null, history: [] }],
    defects: [{ id: 'BUG-101', projectId: 'PRJ-101', caseId: 'TC-101', runId: 'RUN-101', title: 'Broken', status: 'New', severity: 'High', assignedTo: null, reportedBy: 'U-104', createdAt: NOW, updatedAt: NOW, attachments: [], history: [{ status: 'New', at: NOW, by: 'U-104' }] }],
    comments: [{ id: 'c1', entity: 'testCase', entityId: 'TC-101', userId: 'U-103', text: 'Please check', createdAt: NOW }, { id: 'c2', entity: 'testCase', entityId: 'TC-102', userId: 'U-101', text: 'Hidden', createdAt: NOW }],
    notifications: [{ id: 'n1', userId: 'U-104', type: 'x', title: 'For Tess', body: '', link: '/cases', read: false, createdAt: NOW }, { id: 'n2', userId: 'U-103', type: 'x', title: 'For Lena', body: '', link: '/cases', read: false, createdAt: NOW }],
    activity: [{ id: 'a1', userId: 'U-101', action: 'created', entity: 'project', entityId: 'PRJ-102', label: 'Secret', detail: '', projectId: 'PRJ-102', at: NOW }],
  };
}
