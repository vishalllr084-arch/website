import { useData } from '../context/dataStore';
import { api } from './api';
import { COLLECTIONS } from '../utils/constants';
import { downloadBlob } from '../utils/files';

const two = (n) => String(n).padStart(2, '0');
/** The time is in the name, so a safety copy never looks like the backup made earlier that day. */
const stamp = (d = new Date()) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}`;

/** Every record as one JSON file, attachments included. The server also has records this page does not show. */
export async function downloadBackup(name = 'testdeck-backup') {
  const state = api.backup ? await api.backup() : useData.getState();
  const data = Object.fromEntries(COLLECTIONS.map((c) => [c, state[c]]));
  downloadBlob(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), `${name}-${stamp()}.json`);
}

// Lists that the app cannot show a record without.
const NEEDED = { testCases: ['steps'], runs: ['history', 'stepResults'], projects: ['memberIds', 'environments'], defects: ['history'], roles: ['permissions'] };
const wrong = (why) => new Error(`This file cannot be restored: ${why}`);

/** Reads a backup file and checks it completely before anything is changed. Returns { collection: records }. */
export async function readBackup(file) {
  let raw;
  try {
    raw = JSON.parse(await file.text());
  } catch {
    throw wrong('it is not a TestDeck backup. Choose a file that was saved with Download backup.');
  }
  return checkBackup(raw);
}

/** The same check for data that did not come from a file. */
export function checkBackup(raw) {
  if (!['meta', 'roles', 'users', 'projects', 'testCases'].every((c) => Array.isArray(raw?.[c]))) throw wrong('it is not a TestDeck backup. Choose a file that was saved with Download backup.');

  const data = Object.fromEntries(COLLECTIONS.map((c) => [c, raw[c] ?? []])); // older backups can lack newer lists
  COLLECTIONS.forEach((c) => {
    const ids = new Set();
    if (!Array.isArray(data[c])) throw wrong(`the list "${c}" is damaged.`);
    data[c].forEach((r) => {
      if (typeof r?.id !== 'string' || !r.id || ids.has(r.id) || (NEEDED[c] || []).some((f) => !Array.isArray(r[f]))) throw wrong(`the list "${c}" is damaged.`);
      ids.add(r.id);
    });
  });
  if (!data.meta.some((m) => m.id === 'settings' && m.modules)) throw wrong('its settings are missing.');
  if (!data.users.some((u) => u.role === 'Admin' && u.status === 'Active')) throw wrong('it has no active admin, so nobody could manage TestDeck afterwards.');
  return data;
}
