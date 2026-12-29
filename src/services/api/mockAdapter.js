import { removeSamples } from '../../data/removeSamples';
import { buildSeed, NO_SAMPLES } from '../../data/seed';
import { COLLECTIONS } from '../../utils/constants';

// Stand-in for the backend. IndexedDB rather than localStorage, because screenshots
// quickly pass localStorage's 5 MB limit.
const DB_NAME = 'tcms';
const DB_VERSION = 2; // raise it when COLLECTIONS grows
let dbPromise;

function open() {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    let gaveUp = false;
    // Only the stores that are missing: existing records stay where they are.
    req.onupgradeneeded = () => COLLECTIONS.filter((c) => !req.result.objectStoreNames.contains(c)).forEach((c) => req.result.createObjectStore(c, { keyPath: 'id' }));
    req.onsuccess = () => {
      const db = req.result;
      if (gaveUp) { db.close(); return; }
      // Let a newer version of the app in another tab upgrade the storage.
      db.onversionchange = () => { db.close(); dbPromise = null; };
      resolve(db);
    };
    req.onblocked = () => { gaveUp = true; dbPromise = null; reject(new Error('The app was updated. Close its other tabs, then try again.')); };
    req.onerror = () => { dbPromise = null; reject(new Error('Browser storage is unavailable. Allow site data for this page and reload.')); };
  });
  return dbPromise;
}

const done = (tx) => new Promise((resolve, reject) => {
  tx.oncomplete = () => resolve();
  tx.onerror = tx.onabort = () => {
    const name = tx.error?.name;
    const err = new Error(name === 'QuotaExceededError' ? 'Browser storage is full. Remove some attachments and try again.' : 'The change could not be saved.');
    err.conflict = name === 'ConstraintError';
    reject(err);
  };
});

async function fill(data) {
  const tx = (await open()).transaction(COLLECTIONS, 'readwrite');
  COLLECTIONS.forEach((c) => {
    const store = tx.objectStore(c);
    store.clear();
    (data[c] || []).forEach((record) => store.put(record));
  });
  await done(tx);
}

/** Reads and rewrites in one transaction, so a second tab cannot save something in between. */
async function cleanUp() {
  const tx = (await open()).transaction(COLLECTIONS, 'readwrite');
  const requests = COLLECTIONS.map((c) => tx.objectStore(c).getAll());
  requests.at(-1).onsuccess = () => {
    try {
      const data = Object.fromEntries(COLLECTIONS.map((c, i) => [c, requests[i].result]));
      if (data.meta.some((m) => m.id === NO_SAMPLES.id)) return;
      const next = removeSamples(data);
      COLLECTIONS.forEach((c) => {
        const store = tx.objectStore(c);
        store.clear();
        next[c].forEach((record) => store.put(record));
      });
    } catch {
      tx.abort(); // nothing is lost: the old records stay as they were
    }
  };
  await done(tx);
}

const readAll = async () => {
  const tx = (await open()).transaction(COLLECTIONS, 'readonly');
  const requests = COLLECTIONS.map((c) => tx.objectStore(c).getAll());
  await done(tx);
  return Object.fromEntries(COLLECTIONS.map((c, i) => [c, requests[i].result]));
};

/** The records kept in this browser, to copy them to the server. Null when there are none. Changes nothing. */
export async function readBrowserData() {
  if (indexedDB.databases && !(await indexedDB.databases()).some((d) => d.name === DB_NAME)) return null; // opening it would create it
  const data = await readAll();
  if (!data.meta.length) return null;
  return data.meta.some((m) => m.id === NO_SAMPLES.id) ? data : removeSamples(data);
}

export const mockAdapter = {
  async loadAll() {
    let data = await readAll();
    if (!data.meta.length) {
      await fill(buildSeed());
      data = await readAll();
    } else if (!data.meta.some((m) => m.id === NO_SAMPLES.id)) {
      await cleanUp();
      data = await readAll();
    }
    return data;
  },

  /** Applies every operation in one transaction: all of them are saved, or none. */
  async commit(ops) {
    const tx = (await open()).transaction([...new Set(ops.map((o) => o.collection))], 'readwrite');
    ops.forEach(({ type, collection, id, record }) => {
      const store = tx.objectStore(collection);
      if (type === 'create') store.add(record); // add() fails if the ID exists
      else if (type === 'update') store.put(record);
      else store.delete(id);
    });
    await done(tx);
  },

  reset: () => fill(buildSeed()),
};
