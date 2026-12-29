import { create } from 'zustand';
import { api } from '../services/api';
import { hasPermission } from '../utils/access';
import { COLLECTIONS, ID_PREFIX } from '../utils/constants';
import { uid } from '../utils/format';
import { SIGN_IN, useSession } from './sessionStore';
import { useToasts, useUi } from './uiStore';

const empty = Object.fromEntries(COLLECTIONS.map((c) => [c, []]));
// With the server, other tabs find out the same way as other people: see watchForNews().
const channel = !SIGN_IN && 'BroadcastChannel' in window ? new BroadcastChannel('tcms') : null;

/** Every record the app knows about. Read it with hooks; change it only through mutate(). */
export const useData = create((set, get) => ({
  ...empty,
  status: 'loading', // loading | ready | error
  error: null,
  async load() {
    const { userId } = useSession.getState();
    const someoneElse = () => useSession.getState().userId !== userId; // signed out or in while this was loading
    try {
      const records = await api.loadAll();
      if (!someoneElse()) set({ ...records, status: 'ready', error: null });
    } catch (e) {
      if (someoneElse()) return;
      // What is on screen stays there when only a refresh failed.
      if (!SIGN_IN || get().status !== 'ready') set({ status: 'error', error: e.message });
    }
  },
}));

// Another tab saved something: pick up its changes.
if (channel) channel.onmessage = () => useData.getState().load();

if (SIGN_IN) {
  // Nobody sees the records of the person who used this page before.
  useSession.subscribe((s, before) => {
    if (s.userId !== before.userId || s.status !== before.status) {
      useData.setState({ ...empty, status: 'loading', error: null });
      useToasts.setState({ toasts: [] });
    } else if (before.ended && !s.ended) refreshData();
  });
}

/** Loads the records again after the saves that are still under way, so none of them disappears from the screen. */
export function refreshData() {
  const job = queue.then(() => useData.getState().load());
  queue = job.catch(() => {});
  return job;
}

const NEWS_EVERY = 8000;
/** With the server: picks up what others saved, while the page is visible. */
function watchForNews() {
  let asking = false;
  const ask = async () => {
    const { status, ended } = useSession.getState();
    if (asking || document.hidden || ended || status !== 'ready' || useData.getState().status !== 'ready') return;
    asking = true;
    try {
      // Waits for our own saves, so none of them is mistaken for one of someone else.
      const asked = queue.then(() => api.hasNews());
      queue = asked.catch(() => {});
      if (await asked) await refreshData();
    } catch { /* asked again in a moment */ } finally {
      asking = false;
    }
  };
  setInterval(ask, NEWS_EVERY);
  document.addEventListener('visibilitychange', ask);
  window.addEventListener('focus', ask);
}

export async function resetData() {
  await api.reset();
  if (SIGN_IN) await useSession.getState().check(); // your own ID can be a new one
  await useData.getState().load();
  channel?.postMessage('changed');
}

/** Replaces every record with the ones in data, in one save. data comes from readBackup(), which checks it. */
export function restoreData(data) {
  const job = queue.then(async () => {
    const state = useData.getState();
    if (!can(state, currentUser(state), 'settings.manage')) throw new Error('Your role does not allow this. Ask an admin for access.');
    if (api.restore) { // the server replaces everything itself, and keeps the passwords
      await api.restore(data);
      await useSession.getState().check();
      await useData.getState().load();
      return;
    }
    const ops = COLLECTIONS.flatMap((collection) => {
      const before = new Set(state[collection].map((r) => r.id));
      const after = new Set(data[collection].map((r) => r.id));
      return [
        ...state[collection].filter((r) => !after.has(r.id)).map(({ id }) => ({ type: 'remove', collection, id })),
        ...data[collection].map((record) => ({ type: before.has(record.id) ? 'update' : 'create', collection, id: record.id, record })),
      ];
    });
    try {
      await api.commit(ops);
    } finally {
      await useData.getState().load(); // also after a failure, in case someone else changed something
    }
    channel?.postMessage('changed');
  });
  queue = job.catch(() => {});
  return job;
}

export function currentUser(state) {
  if (SIGN_IN) return state.users.find((u) => u.id === useSession.getState().userId);
  const { userId } = useUi.getState();
  return state.users.find((u) => u.id === userId && u.status === 'Active') || state.users.find((u) => u.role === 'Admin' && u.status === 'Active');
}

export const can = (state, user, permission) => hasPermission(state.roles, user, permission);

/** Collects changes to several records so they can be saved together. */
function createTx(state, user) {
  const pending = new Map(); // "collection/id" → op
  const now = new Date().toISOString();
  const counters = { ...state.meta.find((m) => m.id === 'counters') };
  let countersChanged = false;

  const tx = {
    now,
    user,
    get(collection, id) {
      const op = pending.get(`${collection}/${id}`);
      if (op) return op.type === 'remove' ? undefined : op.record;
      return state[collection].find((r) => r.id === id);
    },
    /** The first match, including records created or changed in this transaction. */
    find(collection, test) {
      return [...pending.values()].find((o) => o.collection === collection && o.type !== 'remove' && test(o.record))?.record
        || state[collection].find((r) => !pending.has(`${collection}/${r.id}`) && test(r));
    },
    create(collection, data) {
      let { id } = data;
      if (!id && ID_PREFIX[collection]) {
        counters[collection] = (counters[collection] || 100) + 1;
        countersChanged = true;
        id = `${ID_PREFIX[collection]}-${counters[collection]}`;
      }
      const record = { ...data, id: id || uid() };
      pending.set(`${collection}/${record.id}`, { type: 'create', collection, id: record.id, record });
      return record;
    },
    update(collection, id, patch) {
      const current = tx.get(collection, id);
      if (!current) throw new Error('This record no longer exists. Someone may have deleted it.');
      const record = { ...current, ...patch, id };
      const previous = pending.get(`${collection}/${id}`);
      pending.set(`${collection}/${id}`, { type: previous?.type === 'create' ? 'create' : 'update', collection, id, record });
      return record;
    },
    remove(collection, id) {
      const key = `${collection}/${id}`;
      if (pending.get(key)?.type === 'create') pending.delete(key);
      else pending.set(key, { type: 'remove', collection, id });
    },
    removeWhere(collection, test) {
      state[collection].filter(test).forEach((r) => tx.remove(collection, r.id));
    },
    log(action, entity, record, detail = '') {
      tx.create('activity', {
        userId: user.id, action, entity, entityId: record.id, label: record.name || record.title || record.id, detail,
        projectId: entity === 'project' ? record.id : record.projectId || null, at: now,
      });
    },
    notify(userId, type, title, body, link) {
      if (userId && userId !== user.id) tx.create('notifications', { userId, type, title, body, link, read: false, createdAt: now });
    },
    finish() {
      if (countersChanged) tx.update('meta', 'counters', counters);
      return [...pending.values()];
    },
  };
  return tx;
}

function applyOps(state, ops) {
  const next = {};
  const byCollection = new Map();
  ops.forEach((op) => {
    if (!byCollection.has(op.collection)) byCollection.set(op.collection, []);
    byCollection.get(op.collection).push(op);
  });
  byCollection.forEach((list, collection) => {
    const changed = new Map(list.filter((o) => o.type !== 'create').map((o) => [o.id, o]));
    next[collection] = state[collection]
      .filter((r) => changed.get(r.id)?.type !== 'remove')
      .map((r) => changed.get(r.id)?.record || r)
      .concat(list.filter((o) => o.type === 'create').map((o) => o.record));
  });
  return next;
}

let queue = Promise.resolve();

/**
 * The single way to change data. Checks the permission, lets `build(tx, state)` describe the
 * changes, saves them in one request, then updates the screen. Calls run one after another,
 * so generated IDs never clash.
 */
export function mutate(permission, build) {
  const attempt = async (triesLeft) => {
    const state = useData.getState();
    const user = currentUser(state);
    if (permission && !can(state, user, permission)) throw new Error('Your role does not allow this. Ask an admin for access.');
    const tx = createTx(state, user);
    const result = build(tx, state);
    const ops = tx.finish();
    if (!ops.length) return result;
    let saved;
    try {
      saved = await api.commit(ops);
    } catch (e) {
      if (!e.conflict) throw e;
      await useData.getState().load();
      // Someone else created a record in the meantime and got our ID. Nothing of theirs is at risk, so take the next one.
      if (e.code === 'id-taken' && triesLeft) return attempt(triesLeft - 1);
      throw new Error('Someone else changed this data at the same time. The latest version is loaded; try again.');
    }
    useData.setState((s) => applyOps(s, ops));
    if (saved?.refresh) await useData.getState().load();
    channel?.postMessage('changed');
    return result;
  };
  const job = queue.then(() => attempt(3));
  queue = job.catch(() => {});
  return job;
}

if (SIGN_IN) watchForNews();
