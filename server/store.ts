import { hasPermission, seesAllProjects } from '../src/utils/access.js';
import { authorize } from './access.ts';
import type { Db, Sql } from './db.ts';
import { HttpError } from './errors.ts';
import { tableOf, TABLES, type Data, type Op, type Row } from './schema.ts';

/** Reading and saving records. Table and column names come from schema.ts only, never from a request. */

interface Stored { data: Row; rev: number }
const CHUNK = 500; // records per statement

async function inChunks<T>(items: T[], work: (part: T[]) => Promise<unknown>) {
  for (let i = 0; i < items.length; i += CHUNK) await work(items.slice(i, i + CHUNK));
}

/* ---------- Reading ---------- */

/** Records with their revision, oldest ID first. where: a condition on the table, which is called t. */
async function read(sql: Sql, collection: string, where = 'true', params: unknown[] = []): Promise<Stored[]> {
  const { table, list } = tableOf(collection);
  const rows = await sql.query<Stored>(`SELECT data, rev FROM ${table} t WHERE ${where} ORDER BY id COLLATE "C"`, params);
  if (!list || !rows.length) return rows;
  const items = await sql.query<{ parent_id: string; data: unknown }>(`SELECT c.parent_id, c.data FROM ${list.table} c JOIN ${table} t ON t.id = c.parent_id WHERE ${where} ORDER BY c.parent_id, c.position`, params);
  const byParent = Map.groupBy(items, (i) => i.parent_id);
  return rows.map(({ data, rev }) => ({ rev, data: { ...data, [list.field]: (byParent.get(data.id) ?? []).map((i) => i.data) } }));
}

export interface Access { user: Row; roles: Row[]; everywhere: boolean; projectIds: Set<string> }

/** Who this is and what they may see, read again for every request, so a change of role works at once. */
export async function loadAccess(sql: Sql, userId: string): Promise<Access> {
  const [found] = await read(sql, 'users', 'id = $1', [userId]);
  if (!found || found.data.status !== 'Active') throw new HttpError(401, 'Your account is not active any more. Ask an admin.', 'signed-out');
  const roles = (await read(sql, 'roles')).map((r) => r.data);
  const everywhere = seesAllProjects(roles, found.data);
  const projects = await sql.query<{ id: string; data: Row }>('SELECT id, data FROM projects');
  const mine = projects.filter((p) => everywhere || (p.data.memberIds as string[]).includes(userId));
  return { user: found.data, roles, everywhere, projectIds: new Set(mine.map((p) => p.id)) };
}

/** What each person may see: their projects, everything that belongs to those, and their own notifications. */
function visible(collection: string, { user, everywhere, projectIds }: Access): [string, unknown[]] {
  if (collection === 'notifications') return ['user_id = $1', [user.id]];
  if (everywhere) return ['true', []];
  const mine = [[...projectIds]];
  const has = (column: string) => tableOf(collection).links?.some((l) => l.column === column);
  if (collection === 'projects') return ['t.id = ANY($1::text[])', mine];
  if (collection === 'activity') return ['(t.project_id IS NULL OR t.project_id = ANY($1::text[]))', mine];
  if (collection === 'versions') return ['t.case_id IN (SELECT id FROM test_cases WHERE project_id = ANY($1::text[]))', mine];
  if (collection === 'comments') return ['(t.entity_id IN (SELECT id FROM test_cases WHERE project_id = ANY($1::text[])) OR t.entity_id IN (SELECT id FROM defects WHERE project_id = ANY($1::text[])))', mine];
  return has('project_id') ? ['t.project_id = ANY($1::text[])', mine] : ['true', []];
}

/** The records of one collection that this person may see. */
export const listRecords = (sql: Sql, access: Access, collection: string) => read(sql, collection, ...visible(collection, access));

export const currentChange = async (sql: Sql) => (await sql.query<{ change: number }>('SELECT change FROM app_state'))[0]?.change ?? 0;

/** Everything this person may see, as it was at one moment. */
export const snapshot = (db: Db, userId: string) => db.tx(async (sql) => {
  await sql.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');
  const access = await loadAccess(sql, userId);
  const collections: Data = {};
  const revs: Record<string, number[]> = {};
  for (const collection of Object.keys(TABLES)) {
    const rows = await listRecords(sql, access, collection);
    collections[collection] = rows.map((r) => r.data);
    revs[collection] = rows.map((r) => r.rev);
  }
  return { change: await currentChange(sql), collections, revs };
});

/** Every record, for a backup. */
export const readAll = (db: Db) => db.tx(async (sql) => {
  await sql.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');
  const data: Data = {};
  for (const collection of Object.keys(TABLES)) data[collection] = (await read(sql, collection)).map((r) => r.data);
  return data;
});

/* ---------- Writing ---------- */

/** Counts this save. The row stays locked until the transaction ends, so saves run one after another. */
async function nextChange(sql: Sql) {
  const [row] = await sql.query<{ change: number }>('UPDATE app_state SET change = change + 1 RETURNING change');
  if (!row) throw new Error('app_state is empty.');
  return row.change;
}

async function write(sql: Sql, collection: string, records: Row[], rev: number, isNew: boolean) {
  const { table, list } = tableOf(collection);
  await inChunks(records, async (part) => {
    const rows = list ? part.map(({ [list.field]: _list, ...rest }) => rest) : part;
    const values = JSON.stringify(rows);
    if (isNew) await sql.query(`INSERT INTO ${table} (id, data, rev) SELECT v.value->>'id', v.value, $2::integer FROM json_array_elements($1::json) v`, [values, rev]);
    else await sql.query(`UPDATE ${table} t SET data = v.value, rev = $2::integer FROM json_array_elements($1::json) v WHERE t.id = v.value->>'id'`, [values, rev]);
    if (!list) return;
    if (!isNew) await sql.query(`DELETE FROM ${list.table} WHERE parent_id = ANY($1::text[])`, [part.map((r) => r.id)]);
    const items = part.flatMap((r) => ((r[list.field] as unknown[] | undefined) ?? []).map((data, position) => ({ parent: r.id, position, data })));
    if (items.length) await sql.query(`INSERT INTO ${list.table} (parent_id, position, data) SELECT v.value->>'parent', (v.value->>'position')::integer, v.value->'data' FROM json_array_elements($1::json) v`, [JSON.stringify(items)]);
  });
}

/** Everything that is deleted along with the given records, because it cannot exist without them. The app usually lists all of it already. */
async function withDependents(sql: Sql, removed: Map<string, Set<string>>) {
  let added = 0;
  for (const [from, { table, links = [] }] of Object.entries(TABLES)) { // parents come before children
    for (const link of links.filter((l) => l.cascade && removed.get(l.to)?.size)) {
      const known = removed.get(from) ?? new Set<string>();
      const rows = await sql.query<{ id: string }>(`SELECT id FROM ${table} t WHERE t.${link.column} = ANY($1::text[])`, [[...removed.get(link.to) ?? []]]);
      rows.filter((r) => !known.has(r.id)).forEach((r) => { known.add(r.id); added += 1; });
      removed.set(from, known);
    }
  }
  return added;
}

/** Empties the links to records that are being deleted. Usually the app has done this already. Returns how many were left. */
async function clearLinks(sql: Sql, collection: string, ids: string[], rev: number) {
  let cleared = 0;
  for (const [from, { links = [] }] of Object.entries(TABLES)) {
    for (const link of links.filter((l) => l.to === collection && !l.required)) {
      const rows = await read(sql, from, `t.${link.column} = ANY($1::text[])`, [ids]);
      await write(sql, from, rows.map((r) => ({ ...r.data, [link.field]: null })), rev, false);
      cleared += rows.length;
    }
  }
  return cleared;
}

async function requireAdmin(sql: Sql) {
  const rows = await sql.query("SELECT 1 FROM users u JOIN credentials c ON c.user_id = u.id WHERE u.role = 'Admin' AND u.status = 'Active' LIMIT 1");
  if (!rows.length) throw new HttpError(409, 'This is the only admin who can sign in. Give someone else the Admin role and a password first.');
}

const isCounters = (o: Op) => o.collection === 'meta' && o.id === 'counters';
const LIST_ORDER = Object.keys(TABLES);

/**
 * Saves a list of changes for this person: all of them, or none. An update carries the revision it is based on. If the
 * record was saved by someone else since, nothing is saved, so nobody overwrites work they have not seen.
 */
export const commit = (db: Db, userId: string, ops: Op[]) => db.tx(async (sql) => {
  const change = await nextChange(sql);
  const access = await loadAccess(sql, userId);

  // The records as they are now, and the ones a comment or a version is about.
  const wanted = new Map<string, Set<string>>();
  const want = (collection: string, id: unknown) => { if (typeof id === 'string') wanted.set(collection, (wanted.get(collection) ?? new Set()).add(id)); };
  ops.forEach(({ collection, id, record }) => {
    want(collection, id);
    if (collection === 'comments' && record) want(record.entity === 'defect' ? 'defects' : 'testCases', record.entityId);
    if (collection === 'versions' && record) want('testCases', record.caseId);
    if (collection === 'runs' && record) want('cycles', record.cycleId);
  });
  const stored = new Map<string, Stored>();
  for (const [collection, ids] of wanted) {
    (await read(sql, collection, 't.id = ANY($1::text[])', [[...ids]])).forEach((r) => stored.set(`${collection}/${r.data.id}`, r));
  }

  const isActivity = (o: Op) => o.collection === 'activity';
  const checked = ops.map((o) => {
    const before = stored.get(`${o.collection}/${o.id}`);
    if (o.type === 'create' && before) throw new HttpError(409, `${o.id} already exists.`, 'id-taken');
    if (o.type === 'update' && !before) throw new HttpError(409, `${o.id} no longer exists.`, 'conflict');
    // Two people creating records at the same time both raise the counters, so those are combined below.
    if (o.type === 'update' && o.rev !== undefined && o.rev !== before?.rev && !isCounters(o)) throw new HttpError(409, `${o.id} was changed by someone else.`, 'conflict');
    // The audit log uses the clock of the server.
    return isActivity(o) && o.record ? { ...o, record: { ...o.record, at: new Date().toISOString() } } : o;
  });
  authorize(access, checked, { stored: (collection, id) => stored.get(`${collection}/${String(id)}`)?.data });

  const counters = checked.find(isCounters);
  if (counters?.record) {
    const before = stored.get('meta/counters')?.data ?? {};
    counters.record = { ...before, ...Object.fromEntries(Object.entries(counters.record).filter(([k, v]) => k !== 'id' && Number.isSafeInteger(v)).map(([k, v]) => [k, Math.max(v as number, Number((before as Row)[k]) || 0)])), id: 'counters' };
  }

  let cleared = 0;
  for (const collection of LIST_ORDER) {
    const of = (type: Op['type']) => checked.filter((o) => o.collection === collection && o.type === type);
    await write(sql, collection, of('create').flatMap((o) => o.record ?? []), change, true);
    await write(sql, collection, of('update').flatMap((o) => o.record ?? []), change, false);
  }
  const removed = Map.groupBy(checked.filter((o) => o.type === 'remove'), (o) => o.collection);
  const gone = new Map([...removed].map(([collection, list]) => [collection, new Set(list.map((o) => o.id))]));
  if (gone.size) cleared += await withDependents(sql, gone);
  for (const collection of LIST_ORDER) {
    const ids = [...gone.get(collection) ?? []];
    if (!ids.length) continue;
    await sql.query(`DELETE FROM ${tableOf(collection).table} WHERE id = ANY($1::text[])`, [ids]);
    cleared += await clearLinks(sql, collection, ids, change);
  }

  const people = checked.filter((o) => o.collection === 'users');
  if (people.length) {
    await requireAdmin(sql);
    await sql.query("DELETE FROM sessions s USING users u WHERE u.id = s.user_id AND u.status <> 'Active'");
  }
  await sql.query('SET CONSTRAINTS ALL IMMEDIATE'); // so a broken link is reported here
  // refresh: more was changed than the app asked for, so it must load the records again.
  return { change, refresh: cleared > 0 };
});

/* ---------- Replacing everything ---------- */

/**
 * Replaces all records. Passwords stay with the person who has the same email address. `me` is who does this: they are
 * found by ID or email, or added, and always end up as an active admin. Returns their ID, which may be a new one.
 */
export async function replaceAll(sql: Sql, data: Data, me: { id?: string | undefined; name: string; email: string }) {
  const change = await nextChange(sql);
  const users = data.users ?? [];
  const sameEmail = (u: Row) => String(u.email).toLowerCase() === me.email.toLowerCase();
  const found = me.id ? users.find((u) => u.id === me.id) : users.find(sameEmail);
  if (me.id && !found) throw new HttpError(400, 'The person you chose is not in this data.');
  if (users.some((u) => u !== found && sameEmail(u))) throw new HttpError(400, 'Someone else in this data already has this email address.');
  const counters: Row = (data.meta ?? []).find((m) => m.id === 'counters') ?? { id: 'counters' };
  let myId = found?.id;
  if (!myId) {
    counters.users = (Number(counters.users) || 100) + 1;
    myId = `U-${String(counters.users)}`;
  }
  const record: Row = { createdAt: new Date().toISOString(), ...found, id: myId, name: me.name, email: me.email, role: 'Admin', status: 'Active' };
  const next: Data = {
    ...data,
    meta: [...(data.meta ?? []).filter((m) => m.id !== 'counters'), counters],
    users: found ? users.map((u) => (u === found ? record : u)) : [...users, record],
  };

  const passwords = await sql.query<Record<string, unknown> & { email: string }>('SELECT c.*, u.email FROM credentials c JOIN users u ON u.id = c.user_id');
  const sessions = await sql.query<Record<string, unknown> & { email: string }>('SELECT s.*, u.email FROM sessions s JOIN users u ON u.id = s.user_id');
  await sql.query(`TRUNCATE ${Object.values(TABLES).flatMap((t) => [t.table, ...(t.list ? [t.list.table] : [])]).join(', ')} CASCADE`);
  for (const collection of LIST_ORDER) await write(sql, collection, next[collection] ?? [], change, true);

  const idOf = new Map((next.users ?? []).map((u) => [String(u.email).toLowerCase(), u]));
  for (const p of passwords) {
    const user = idOf.get(p.email);
    if (user) await sql.query('INSERT INTO credentials (user_id, password_hash, must_change, expires_at, failed_count, locked_until, updated_at) VALUES ($1, $2, $3, $4, $5, $6, $7)', [user.id, p.password_hash, p.must_change, p.expires_at, p.failed_count, p.locked_until, p.updated_at]);
  }
  for (const s of sessions) {
    const user = idOf.get(s.email);
    if (user?.status === 'Active') await sql.query('INSERT INTO sessions (token_hash, id, user_id, user_agent, created_at, last_seen_at, expires_at) VALUES ($1, $2, $3, $4, $5, $6, $7)', [s.token_hash, s.id, user.id, s.user_agent, s.created_at, s.last_seen_at, s.expires_at]);
  }
  await sql.query('SET CONSTRAINTS ALL IMMEDIATE');
  return myId;
}

export function requirePermission({ user, roles }: Access, permission: string) {
  if (!hasPermission(roles, user, permission)) throw new HttpError(403, 'Your role does not allow this. Ask an admin for access.');
}
