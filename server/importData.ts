import { z } from 'zod';
import { buildSeed } from '../src/data/seed.js';
import { DEFAULT_ROLES, ID_PREFIX } from '../src/utils/constants.js';
import { HttpError } from './errors.ts';
import { tableOf, TABLES, type Data, type Row } from './schema.ts';

const NAMES: Record<string, string> = { suites: 'test suite', testCases: 'test case', versions: 'earlier version', cycles: 'test cycle', runs: 'test in a cycle', comments: 'comment', notifications: 'notification', imports: 'import' };

/** An installation without anyone in it. */
export const emptyData = (): Data => {
  const seed = buildSeed() as Data;
  return { ...seed, users: [], meta: (seed.meta ?? []).map((m) => (m.id === 'counters' ? { id: 'counters' } : m)) };
};

/**
 * Prepares a backup or the data of a browser for the database. The browser never checked links between records, so some
 * may point at something that was deleted. Such a link is emptied. A record that cannot exist without it is left out;
 * the app could not show it either. Returns the data and a note about everything that was left out.
 */
export function prepare(body: unknown): { data: Data; notes: string[] } {
  const shape = z.record(z.string(), z.unknown()).safeParse(body);
  const wrong = (why: string) => new HttpError(400, `This data cannot be used: ${why}`);
  if (!shape.success) throw wrong('it is not a TestDeck backup.');
  const notes: string[] = [];
  const data: Data = {};
  for (const collection of Object.keys(TABLES)) {
    const rows = shape.data[collection] ?? [];
    if (!Array.isArray(rows) || rows.some((r) => typeof r !== 'object' || !r || typeof (r as Row).id !== 'string' || !(r as Row).id)) throw wrong(`the list "${collection}" is damaged.`);
    if (new Set(rows.map((r: Row) => r.id)).size !== rows.length) throw wrong(`the list "${collection}" has the same ID twice.`);
    const { list } = tableOf(collection);
    if (list && rows.some((r: Row) => r[list.field] != null && !Array.isArray(r[list.field]))) throw wrong(`the list "${collection}" is damaged.`);
    data[collection] = structuredClone(rows) as Row[];
  }
  const of = (collection: string) => data[collection] ?? [];
  if (!of('meta').some((m) => m.id === 'settings' && m.modules)) throw wrong('its settings are missing.');

  // An attachment is always an embedded file. Anything else could be a link that runs a script when it is opened.
  const files = [...of('testCases'), ...of('defects'), ...of('runs').flatMap((r) => (r.history as Row[] | undefined) ?? [])].flatMap((r) => (Array.isArray(r.attachments) ? r.attachments as Row[] : []));
  if (files.some((f) => !/^data:/.test(String(f?.dataUrl)))) throw wrong('one of its attachments is damaged.');

  const emails = new Set<string>();
  of('users').forEach((u) => {
    u.email = String(u.email ?? '').trim();
    const email = String(u.email).toLowerCase();
    if (!email) throw wrong(`${String(u.name || u.id)} has no email address.`);
    if (emails.has(email)) throw wrong(`two people have the email address ${email}. Change one of them and try again.`);
    emails.add(email);
  });
  const roles = new Set(of('roles').map((r) => r.id));
  data.roles = [...of('roles').filter((r) => r.id !== 'Admin').map((r) => ({ ...r, permissions: Array.isArray(r.permissions) ? r.permissions : [] })), ...(DEFAULT_ROLES as Row[]).filter((r) => r.id === 'Admin' || !roles.has(r.id)).map((r) => ({ ...r }))];
  const roleIds = new Set(data.roles.map((r) => r.id));
  of('users').forEach((u) => { if (!roleIds.has(String(u.role))) { notes.push(`${String(u.name)} had a role that does not exist and is now a Viewer.`); u.role = 'Viewer'; } });

  // Parents come first in TABLES, so whatever depends on a record that is left out is left out too.
  const ids = new Map<string, Set<string>>();
  for (const [collection, { links = [] }] of Object.entries(TABLES)) {
    if (collection === 'projects') {
      const admin = of('users').find((u) => u.role === 'Admin' && u.status === 'Active') ?? of('users')[0];
      of('projects').forEach((p) => {
        if (!ids.get('users')?.has(String(p.leadId)) && admin) { notes.push(`${String(p.name)} had no lead any more. ${String(admin.name)} leads it now.`); p.leadId = admin.id; }
        p.memberIds = [...new Set([p.leadId, ...(Array.isArray(p.memberIds) ? p.memberIds as string[] : [])])].filter((m) => ids.get('users')?.has(String(m)));
        p.environments = Array.isArray(p.environments) ? p.environments : [];
      });
    }
    const all = of(collection);
    const kept = all.filter((r) => links.every((l) => !l.required || ids.get(l.to)?.has(String(r[l.field]))));
    if (kept.length < all.length) {
      const n = all.length - kept.length;
      notes.push(`${n} ${NAMES[collection] ?? collection}${n === 1 ? ' was' : 's were'} left out, because what ${n === 1 ? 'it belongs' : 'they belong'} to was deleted.`);
    }
    ids.set(collection, new Set(kept.map((r) => r.id))); // before the links, because a duplicate points into its own collection
    kept.forEach((r) => links.forEach((l) => { if (!l.required && r[l.field] && !ids.get(l.to)?.has(String(r[l.field]))) r[l.field] = null; }));
    data[collection] = kept;
  }

  // IDs must never be given out twice.
  const counters: Row = { ...of('meta').find((m) => m.id === 'counters'), id: 'counters' };
  Object.entries(ID_PREFIX as Record<string, string>).forEach(([collection, prefix]) => {
    const highest = of(collection).reduce((max, r) => Math.max(max, Number(r.id.startsWith(`${prefix}-`) ? r.id.slice(prefix.length + 1) : 0) || 0), 0);
    if (highest > (Number(counters[collection]) || 0)) counters[collection] = highest;
  });
  data.meta = [...of('meta').filter((m) => m.id !== 'counters'), counters];
  return { data, notes };
}
