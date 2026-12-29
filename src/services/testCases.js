import { mutate } from '../context/dataStore';
import { uid } from '../utils/format';

/** Fields recorded in version history, with the names shown to people. */
export const TRACKED_FIELDS = {
  name: 'Name', suiteId: 'Suite', module: 'Module', subModule: 'Sub module', enhancement: 'Enhancement', scenario: 'Test scenario', importance: 'Importance',
  priority: 'Priority', type: 'Test type', description: 'Description', preconditions: 'Preconditions', testData: 'Test data',
  steps: 'Steps', automation: 'Automation', automationRef: 'Automated test', status: 'Status', environment: 'Environment', assignedTo: 'Assigned to', customFields: 'Additional fields', attachments: 'Attachments',
};

// A field that was never filled in and an empty one are the same.
const text = (v) => JSON.stringify(v === '' ? null : v ?? null);
const same = (a, b) => text(a) === text(b);

/** Updates a case and keeps the previous state as a version. Returns the case, unchanged if nothing differs. quiet: no notification. */
export function updateWithVersion(tx, id, patch, note = '', { quiet = false } = {}) {
  const before = tx.get('testCases', id);
  if (!before) throw new Error(`${id} no longer exists. Someone may have deleted it.`);
  const changes = Object.keys(TRACKED_FIELDS).filter((f) => f in patch && !same(before[f], patch[f]));
  if (!changes.length) return before;
  const { attachments, ...snapshot } = before; // files are not versioned
  tx.create('versions', { caseId: id, projectId: before.projectId, version: before.version, savedAt: before.updatedAt, replacedAt: tx.now, replacedBy: tx.user.id, changes, note, snapshot });
  const next = tx.update('testCases', id, { ...patch, version: before.version + 1, updatedAt: tx.now });
  if (changes.includes('assignedTo') && !quiet) notifyAssignee(tx, next);
  return next;
}

const notifyAssignee = (tx, c) => tx.notify(c.assignedTo, 'testCase', `${c.id} was assigned to you`, c.name, `/cases/${c.id}`);

export function createCase(tx, values, { quiet = false } = {}) {
  const c = tx.create('testCases', { attachments: [], ...values, version: 1, createdBy: tx.user.id, createdAt: tx.now, updatedAt: tx.now });
  if (!quiet) notifyAssignee(tx, c);
  return c;
}

export const saveCase = (id, values) => mutate('cases.edit', (tx) => {
  const c = id ? updateWithVersion(tx, id, values) : createCase(tx, values);
  tx.log(id ? 'updated' : 'created', 'testCase', c);
  return c;
});

/** Saves the test cases that AI wrote and a person reviewed. target: { projectId, suiteId, module, enhancement }. drafts: [{ values, model }] */
export const saveGeneratedCases = (target, drafts) => mutate('cases.edit', (tx) => {
  const environment = tx.get('projects', target.projectId).environments[0]?.name || '';
  const saved = drafts.map(({ values, model }) => {
    const { kind, assumptions, name, ...rest } = values;
    return createCase(tx, {
      ...rest, ...target, suiteId: target.suiteId || null, name: name.trim(), subModule: '', type: 'Functional', status: 'Not Executed', environment, assignedTo: null,
      // What the AI had to guess stays with the test case, so the tester sees it too.
      description: assumptions.length ? `Assumed, to be confirmed:\n${assumptions.map((a) => `- ${a}`).join('\n')}` : '',
      generated: { model, at: tx.now, kind },
    }, { quiet: true });
  });
  tx.log('created', 'testCase', saved.length === 1 ? saved[0] : { id: saved[0].id, name: `${saved.length} test cases`, projectId: target.projectId }, 'Written with AI and reviewed');
  return saved;
});

export const duplicateCase = (id) => mutate('cases.edit', (tx) => {
  const { id: _id, automation: _automation, automationRef: _ref, ...source } = tx.get('testCases', id); // the copy has no automated test yet
  const copy = createCase(tx, {
    ...source, name: `${source.name} (copy)`, status: 'Not Executed',
    steps: source.steps.map((s) => ({ ...s, id: uid(), actual: '' })),
  });
  tx.log('created', 'testCase', copy, `Copied from ${id}`);
  return copy;
});

export const bulkUpdateCases = (ids, patch) => mutate('cases.edit', (tx) => {
  ids.forEach((id) => updateWithVersion(tx, id, patch, 'Bulk update'));
  tx.log('updated', 'testCase', { id: ids[0], name: `${ids.length} test cases`, projectId: tx.get('testCases', ids[0]).projectId }, Object.keys(patch).map((f) => TRACKED_FIELDS[f]).join(', '));
});

/** Deletes cases with their runs, versions and comments. Linked defects are kept and unlinked. */
export const deleteCases = (ids) => mutate('cases.delete', (tx, state) => {
  const gone = new Set(ids);
  ids.forEach((id) => { tx.log('deleted', 'testCase', tx.get('testCases', id)); tx.remove('testCases', id); });
  tx.removeWhere('runs', (r) => gone.has(r.caseId));
  tx.removeWhere('versions', (v) => gone.has(v.caseId));
  tx.removeWhere('comments', (c) => gone.has(c.entityId));
  state.defects.filter((d) => gone.has(d.caseId)).forEach((d) => tx.update('defects', d.id, { caseId: null, runId: null }));
});

export const restoreVersion = (caseId, versionId) => mutate('cases.edit', (tx) => {
  const v = tx.get('versions', versionId);
  const patch = Object.fromEntries(Object.keys(TRACKED_FIELDS).filter((f) => f in v.snapshot).map((f) => [f, v.snapshot[f]]));
  if (patch.suiteId && !tx.get('suites', patch.suiteId)) patch.suiteId = null; // the suite was deleted since
  const c = updateWithVersion(tx, caseId, patch, `Restored version ${v.version}`);
  tx.log('restored', 'testCase', c, `Version ${v.version}`);
  return c;
});
