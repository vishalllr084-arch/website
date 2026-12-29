import { can, mutate } from '../../context/dataStore';
import { plural } from '../../utils/format';
import { exportTable } from '../importExport';
import { createCase, updateWithVersion } from '../testCases';
import { toSavedColumns } from './mapping';

/** Database operations of the import: test cases, history and saved mappings. */

const DEFAULTS = { name: '', suiteId: null, subModule: '', enhancement: '', scenario: '', importance: 'Medium', priority: 'P2', type: 'Functional', description: '', preconditions: '', testData: '', status: 'Not Executed', assignedTo: null };

const RESULT = { create: 'Created', update: 'Updated', duplicate: 'Duplicate', failed: 'Failed', removed: 'Skipped' };

function historyRow(r, caseId) {
  const reasons = {
    failed: r.errors, removed: ['Removed in the preview'],
    duplicate: [r.repeats || `Already exists as ${r.match?.id} (same ${r.matchedBy})`],
  }[r.outcome] || [...r.review, ...r.notes];
  return { row: r.row, fileId: r.values.id || '', name: r.values.name || '', module: r.values.module || '', result: RESULT[r.outcome], caseId: caseId || r.match?.id || '', reasons };
}

const countRows = (rows) => {
  const of = (result) => rows.filter((r) => r.result === result).length;
  return { total: rows.length, created: of('Created'), updated: of('Updated'), skipped: of('Skipped'), duplicates: of('Duplicate'), failed: of('Failed') };
};

/**
 * Saves the checked records and the history entry together: all of it, or nothing.
 * records come from checkDrafts(). Returns the history entry.
 */
export const commitImport = ({ projectId, suiteId, file, records, newModules = [], rule }) => mutate('cases.edit', (tx, state) => {
  const project = tx.get('projects', projectId);
  if (!project) throw new Error('This project no longer exists. Choose another project.');
  if (suiteId && !tx.get('suites', suiteId)) throw new Error('This test suite no longer exists. Choose another suite.');
  if (newModules.length) {
    if (!can(state, tx.user, 'settings.manage')) throw new Error('Your role cannot add modules. Ask an admin, or choose an existing module.');
    const settings = tx.get('meta', 'settings');
    tx.update('meta', 'settings', { modules: { ...settings.modules, ...Object.fromEntries(newModules.filter((m) => !settings.modules[m]).map((m) => [m, []])) } });
    tx.log('updated', 'settings', { id: 'settings', name: 'Modules' }, `Added by import: ${newModules.join(', ')}`);
  }
  const environment = project.environments[0]?.name || '';
  const assigned = new Map(); // user → number of cases, so 200 rows do not send 200 notifications
  const rows = records.map((r) => {
    if (r.outcome !== 'create' && r.outcome !== 'update') return historyRow(r);
    const before = r.outcome === 'update' ? tx.get('testCases', r.match.id) : null;
    const saved = r.outcome === 'update'
      ? updateWithVersion(tx, r.match.id, r.data, 'Import', { quiet: true })
      : createCase(tx, { ...DEFAULTS, environment, ...r.data, projectId }, { quiet: true });
    if (saved.assignedTo && saved.assignedTo !== before?.assignedTo) assigned.set(saved.assignedTo, (assigned.get(saved.assignedTo) || 0) + 1);
    const text = r.values.comments;
    // Importing the same file again must not repeat its comments.
    if (text && !(before && state.comments.some((c) => c.entityId === saved.id && c.text === text))) tx.create('comments', { entity: 'testCase', entityId: saved.id, userId: tx.user.id, text, createdAt: tx.now });
    return historyRow(r, saved.id);
  });
  assigned.forEach((count, userId) => tx.notify(userId, 'testCase', `${plural(count, 'test case')} ${count === 1 ? 'was' : 'were'} assigned to you`, `Imported into ${project.name}`, '/cases'));
  const counts = countRows(rows);
  const entry = tx.create('imports', {
    projectId, suiteId: suiteId || null, fileName: file.name, fileSize: file.size, userId: tx.user.id, at: tx.now, rule,
    status: counts.failed ? 'Completed with errors' : 'Completed', counts, rows,
  });
  tx.log('imported', 'project', project, `${file.name}: ${counts.created} created, ${counts.updated} updated`);
  return entry;
});

/** Keeps a trace of an import that could not be saved at all. */
export const recordFailedImport = ({ projectId, suiteId, file, records, rule, message }) => mutate('cases.edit', (tx) => {
  const rows = records.map((r) => (r.outcome === 'create' || r.outcome === 'update' ? { ...historyRow(r), result: 'Failed', caseId: '', reasons: [message] } : historyRow(r)));
  return tx.create('imports', { projectId, suiteId: suiteId || null, fileName: file.name, fileSize: file.size, userId: tx.user.id, at: tx.now, rule, status: 'Failed', counts: countRows(rows), rows });
});

export const needsReport = (entry) => entry.rows.some((r) => ['Failed', 'Duplicate', 'Skipped'].includes(r.result));

/** Every row that was not imported, with the reason. */
export const downloadErrorReport = (entry, format = 'xlsx') => exportTable({
  format, filename: `${entry.fileName.replace(/\.\w+$/, '')}-import-errors`, title: 'Import errors',
  columns: [['row', 'Row in file'], ['fileId', 'ID in file'], ['name', 'Test Case Name'], ['module', 'Module'], ['result', 'Result'], ['reason', 'Reason'], ['caseId', 'Existing test case']].map(([key, label]) => ({ key, label })),
  rows: entry.rows.filter((r) => ['Failed', 'Duplicate', 'Skipped'].includes(r.result)).map((r) => ({ ...r, reason: r.reasons.join('; ') })),
});

/* ---------- Saved mappings ---------- */

/** Saving under a name that exists replaces that mapping. */
export const saveMapping = (name, mapping) => mutate('cases.edit', (tx, state) => {
  const same = state.importMappings.find((m) => m.name.toLowerCase() === name.toLowerCase());
  const values = { name, columns: toSavedColumns(mapping), userId: tx.user.id, updatedAt: tx.now };
  return same ? tx.update('importMappings', same.id, values) : tx.create('importMappings', values);
});
export const deleteMapping = (id) => mutate('cases.edit', (tx) => { tx.remove('importMappings', id); });
