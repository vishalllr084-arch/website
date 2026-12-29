import { isDeepStrictEqual } from 'node:util';
import { hasPermission, mayGiveRole, roleSeesAllProjects, seesAllProjects } from '../src/utils/access.js';
import { DEFAULT_ROLES, DEFECT_FLOW } from '../src/utils/constants.js';
import { HttpError } from './errors.ts';
import type { Op, Row } from './schema.ts';

/**
 * Decides whether a person may save a list of changes. The app checks permissions too, but only to
 * show the right buttons: whoever can reach the server can send it anything.
 *
 * One action changes several records. Recording a result also updates the test case, for example. So
 * the rules look at which fields change, and a tester can set the status of a test case but not its name.
 */
export interface Person { user: Row; roles: Row[]; projectIds: Set<string> }
interface Change { type: Op['type']; id: string; prev?: Row | undefined; next?: Row | undefined }
export interface Known {
  /** The record as it is stored now, before this save. */
  stored(collection: string, id: unknown): Row | undefined;
}

const plain = (v: unknown) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)) as unknown);
/** An empty field and one that was never set are the same. */
const same = (a: unknown, b: unknown) => isDeepStrictEqual(plain(a ?? null), plain(b ?? null));
const list = (v: unknown) => (Array.isArray(v) ? v as Record<string, unknown>[] : []);

function changedFields({ prev = { id: '' }, next = { id: '' } }: Change) {
  return [...new Set([...Object.keys(prev), ...Object.keys(next)])].filter((f) => !same(prev[f], next[f]));
}
const onlyFields = (change: Change, ...allowed: string[]) => changedFields(change).every((f) => allowed.includes(f));

/** Entries of a history are added, never changed or removed. `editable` are the fields a correction may touch. */
function keepsHistory(before: unknown, after: unknown, me: string, editable: (entry: Record<string, unknown>) => unknown = (e) => e) {
  const old = list(before);
  const now = list(after);
  return now.length >= old.length && old.every((e, i) => same(editable(e), editable(now[i] ?? {}))) && now.slice(old.length).every((e) => e.by === me);
}
const withoutActuals = ({ editedBy: _by, editedAt: _at, stepResults, ...entry }: Record<string, unknown>) => ({ ...entry, stepResults: list(stepResults).map(({ actual: _actual, ...s }) => s) });
const withoutProgress = (steps: unknown) => list(steps).map(({ actual: _actual, actualFrom: _from, ...s }) => s);

const DENIED = 'Your role does not allow this. Ask an admin for access.';
const HISTORY = 'Recorded results and history cannot be changed or removed. Reload the page and try again.';

export function authorize({ user, roles, projectIds }: Person, ops: Op[], known: Known) {
  const me = user.id;
  const isAdmin = user.role === 'Admin';
  const can = (permission: string) => hasPermission(roles, user, permission);
  const everywhere = seesAllProjects(roles, user);
  const created = new Map(ops.filter((o) => o.type === 'create').map((o) => [`${o.collection}/${o.id}`, o.record]));
  const removed = new Set(ops.filter((o) => o.type === 'remove').map((o) => `${o.collection}/${o.id}`));
  const goes = (collection: string, id: unknown) => removed.has(`${collection}/${String(id)}`);
  const find = (collection: string, id: unknown) => created.get(`${collection}/${String(id)}`) || known.stored(collection, id);
  const inProject = (id: unknown) => everywhere || projectIds.has(String(id)) || created.has(`projects/${String(id)}`);
  const need = (ok: boolean, message = DENIED) => { if (!ok) throw new HttpError(403, message); };
  const conflict = (ok: boolean, message = HISTORY) => { if (!ok) throw new HttpError(409, message, 'conflict'); };

  const simple = (permission: string) => () => can(permission);
  const RULES: Record<string, (c: Change) => boolean> = {
    meta: ({ type, id }) => type === 'update' && (id === 'counters' || (id === 'settings' && can('settings.manage'))),

    roles({ type, id, prev, next }) {
      if (!can('settings.manage') || id === 'Admin') return false;
      if (type === 'remove') return !DEFAULT_ROLES.some((r: { id: string }) => r.id === id);
      const had = list(prev?.permissions) as unknown[];
      const widens = roleSeesAllProjects(next) && !(prev && roleSeesAllProjects(prev));
      return (list(next?.permissions) as unknown[]).every((p) => had.includes(p) || can(String(p))) && (!widens || everywhere);
    },

    users: ({ type, prev, next }) => type !== 'remove' && can('users.manage')
      && mayGiveRole(roles, user, String(next?.role)) && (!prev || mayGiveRole(roles, user, String(prev.role))),

    projects: (c) => can('projects.manage') || (c.type === 'update' && can('users.manage') && onlyFields(c, 'memberIds')),

    suites: ({ type, prev }) => can('suites.manage') || (type === 'remove' && goes('projects', prev?.projectId)),

    testCases(c) {
      const { type, prev, next } = c;
      if (type === 'remove') return can('cases.delete') || goes('projects', prev?.projectId);
      if (type === 'create') return can('cases.edit') && next?.createdBy === me;
      if (!same(prev?.createdBy, next?.createdBy)) return false;
      if (can('cases.edit')) return true;
      if (can('suites.manage') && onlyFields(c, 'suiteId', 'updatedAt')) return true;
      return (can('execution.run') || can('execution.manage')) && onlyFields(c, 'status', 'environment', 'steps', 'updatedAt') && same(withoutProgress(prev?.steps), withoutProgress(next?.steps));
    },

    versions({ type, prev, next }) {
      if (type === 'remove') return goes('testCases', prev?.caseId);
      return type === 'create' && can('cases.edit') && next?.replacedBy === me && inProject(find('testCases', next?.caseId)?.projectId);
    },

    cycles(c) {
      const { type, prev, next } = c;
      if (can('execution.manage')) return true;
      if (type === 'remove') return goes('projects', prev?.projectId);
      if (!can('execution.run')) return false;
      // A result set outside a cycle goes into the cycle "Direct results"; the first result starts a planned cycle.
      return type === 'create' ? next?.direct === true && next.createdBy === me : onlyFields(c, 'status') && prev?.status === 'Planned' && next?.status === 'In Progress';
    },

    runs(c) {
      const { type, prev, next } = c;
      if (type === 'remove') return can('execution.manage') || goes('cycles', prev?.cycleId) || goes('testCases', prev?.caseId) || goes('projects', prev?.projectId);
      if (!can('execution.run') && !can('execution.manage')) return false;
      conflict(keepsHistory(prev?.history, next?.history, me, withoutActuals));
      if (type === 'create') return can('execution.manage') || find('cycles', next?.cycleId)?.direct === true;
      if (['projectId', 'cycleId', 'caseId'].some((f) => !same(prev?.[f], next?.[f]))) return false;
      if (!can('execution.manage') && !same(prev?.assignedTo, next?.assignedTo)) return false;
      if (!same(prev?.executedAt, next?.executedAt) && next?.executedBy !== me) return false;
      return can('execution.run') || onlyFields(c, 'assignedTo');
    },

    defects(c) {
      const { type, prev, next } = c;
      if (type === 'remove') return can('defects.delete') || goes('projects', prev?.projectId);
      if (!['defects.edit', 'defects.delete', 'cases.delete', 'execution.manage'].some(can)) return false;
      conflict(keepsHistory(prev?.history, next?.history, me) && keepsHistory(prev?.changes, next?.changes, me));
      if (type === 'create') return can('defects.edit') && next?.reportedBy === me && next.status === 'New';
      if (!same(prev?.reportedBy, next?.reportedBy)) return false;
      if (prev?.status !== next?.status) {
        const flow = (DEFECT_FLOW as Record<string, string[]>)[String(prev?.status)] ?? [];
        conflict(flow.includes(String(next?.status)), `A defect cannot move from ${String(prev?.status)} to ${String(next?.status)}. Someone may have moved it already.`);
      }
      if (can('defects.edit')) return true;
      // Deleting a test case, a cycle or a duplicate empties the links to it.
      const links = ['caseId', 'runId', 'duplicateOf'];
      return ['cases.delete', 'execution.manage', 'defects.delete'].some(can) && onlyFields(c, ...links) && links.every((f) => next?.[f] == null || same(prev?.[f], next[f]));
    },

    comments({ type, prev, next }) {
      const collection = (r?: Row) => (r?.entity === 'defect' ? 'defects' : 'testCases');
      if (type === 'remove') return prev?.userId === me || isAdmin || goes(collection(prev), prev?.entityId);
      if (type === 'update' || next?.userId !== me) return false;
      const about = find(collection(next), next.entityId);
      return !!about && inProject(about.projectId) && (can('comments.create') || (can('cases.edit') && next.entity === 'testCase'));
    },

    sharedSteps: simple('library.manage'),
    templates: simple('library.manage'),
    notifications: (c) => (c.type === 'create' ? c.next?.read === false : c.prev?.userId === me && (c.type === 'remove' || onlyFields(c, 'read'))),
    activity: ({ type, next }) => type === 'create' && next?.userId === me,
    imports: ({ type, prev, next }) => (type === 'remove' ? goes('projects', prev?.projectId) : type === 'create' && can('cases.edit') && next?.userId === me),
    importMappings: simple('cases.edit'),
  };

  ops.forEach(({ type, collection, id, record }) => {
    const prev = known.stored(collection, id);
    if (type === 'remove' && !prev) return; // already gone
    const next = type === 'remove' ? undefined : record;
    if (collection === 'projects') need(!prev || inProject(prev.id), 'You do not have access to this project.');
    else [prev, next].forEach((r) => need(r?.projectId == null || inProject(r.projectId), 'You do not have access to this project.'));
    need(RULES[collection]?.({ type, id, prev, next }) ?? false);
  });
}
