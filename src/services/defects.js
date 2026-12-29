import { mutate } from '../context/dataStore';
import { DEFECT_DONE, DEFECT_FLOW } from '../utils/constants';

const link = (d) => `/defects/${d.id}`;

// Edits that are kept in the activity of a defect. Long texts are only named, not copied.
const SHORT = ['title', 'severity', 'priority', 'type', 'assignedTo', 'dueDate', 'module', 'environment', 'caseId', 'foundIn', 'fixedIn', 'rootCause'];
const LONG = ['description', 'stepsToReproduce', 'expected', 'actual', 'attachments'];

function changesBetween(before, values) {
  const text = (v) => (Array.isArray(v) ? v.map((x) => x.name).join('|') : v ?? '');
  const differs = (f) => f in values && text(before[f]) !== text(values[f]);
  return [...SHORT.filter(differs).map((field) => ({ field, from: before[field] ?? '', to: values[field] ?? '' })), ...LONG.filter(differs).map((field) => ({ field }))];
}

export function writeDefect(tx, id, values) {
  const before = id ? tx.get('defects', id) : null;
  if (id && !before) throw new Error('This defect no longer exists.');
  const items = before ? changesBetween(before, values) : [];
  const defect = id
    ? tx.update('defects', id, { ...values, updatedAt: tx.now, ...(items.length && { changes: [...(before.changes || []), { at: tx.now, by: tx.user.id, items }] }) })
    : tx.create('defects', { ...values, status: 'New', reportedBy: tx.user.id, createdAt: tx.now, updatedAt: tx.now, closedAt: null, history: [{ status: 'New', at: tx.now, by: tx.user.id }] });
  if (defect.assignedTo !== before?.assignedTo) tx.notify(defect.assignedTo, 'defect', `${defect.id} was assigned to you`, defect.title, link(defect));
  tx.log(id ? 'updated' : 'reported', 'defect', defect);
  return defect;
}

export const saveDefect = (id, values) => mutate('defects.edit', (tx) => writeDefect(tx, id, values));

/** Changes the same fields on several defects, in one save. */
export const updateDefects = (ids, values) => mutate('defects.edit', (tx) => { ids.forEach((id) => writeDefect(tx, id, values)); });

/**
 * Moves a defect along its workflow. details: { note, fixedIn, rootCause, rejectReason, duplicateOf }, whichever fit the status.
 * To move defects from a page, use moveDefects() in executions.js, which can also send the linked test back for a retest.
 */
export function writeMove(tx, id, status, { note = '', ...fields } = {}) {
  const before = tx.get('defects', id);
  if (!before) throw new Error('This defect no longer exists.');
  if (!DEFECT_FLOW[before.status].includes(status)) throw new Error(`A defect cannot move from ${before.status} to ${status}.`);
  if (fields.duplicateOf === id) throw new Error('A defect cannot be a duplicate of itself.');
  const defect = tx.update('defects', id, {
    ...fields, ...(status === 'Reopened' && { rejectReason: '', duplicateOf: null }),
    status, updatedAt: tx.now, closedAt: DEFECT_DONE.includes(status) ? tx.now : null,
    history: [...before.history, { status, at: tx.now, by: tx.user.id, ...(note && { note }) }],
  });
  // A fix goes back to whoever reported it; a reopened defect goes to whoever fixes it.
  tx.notify(status === 'Reopened' ? defect.assignedTo : defect.reportedBy, 'defect', `${id} is now ${status}`, defect.title, link(defect));
  tx.log('moved', 'defect', defect, `${before.status} to ${status}`);
  return defect;
}

export const deleteDefect = (id) => mutate('defects.delete', (tx, state) => {
  tx.log('deleted', 'defect', tx.get('defects', id));
  state.defects.filter((d) => d.duplicateOf === id).forEach((d) => tx.update('defects', d.id, { duplicateOf: null }));
  tx.removeWhere('comments', (c) => c.entityId === id);
  tx.remove('defects', id);
});
