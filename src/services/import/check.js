import { plural } from '../../utils/format';
import { FIELD, knownValue, plain } from './fields';

/**
 * Validation: compares drafts with the project and decides what happens to each one. Pure functions,
 * so the screen and the import itself always agree.
 */

/** Kept as an additional field when the file's own ID is not used in the app, so a later import finds the test case again. */
export const ORIGINAL_ID = 'Original ID';

export const DUPLICATE_RULES = [
  { value: 'update', label: 'Update the existing test case' },
  { value: 'skip', label: 'Skip the duplicate' },
  { value: 'new', label: 'Import it as a new test case' },
];

const TEXT_FIELDS = ['name', 'subModule', 'scenario', 'description', 'preconditions', 'testData', 'environment', 'enhancement'];
const VALUE_FIELDS = ['importance', 'priority', 'type', 'status'];
const lower = (text) => String(text).trim().toLowerCase();

function createIndex(cases) {
  const byId = new Map();
  const byName = new Map();
  cases.forEach((c) => {
    byId.set(lower(c.id), c);
    const name = plain(c.name);
    byName.set(name, [...(byName.get(name) || []), c]);
  });
  // The app's own IDs win over IDs from other tools.
  cases.forEach((c) => { const original = c.customFields?.[ORIGINAL_ID]; if (original && !byId.has(lower(original))) byId.set(lower(original), c); });
  return { byId, byName };
}

function findExisting(values, index) {
  if (values.id && index.byId.has(lower(values.id))) return { match: index.byId.get(lower(values.id)), by: 'ID' };
  // The same name with another ID from the same tool is another test case.
  const same = (index.byName.get(plain(values.name)) || []).filter((c) => !(values.id && c.customFields?.[ORIGINAL_ID]));
  if (!values.name || !same.length) return {};
  return same.length === 1 ? { match: same[0], by: 'name' } : { several: same.length };
}

const list = (numbers) => (numbers.length > 5 ? `${numbers.slice(0, 5).join(', ')} and ${numbers.length - 5} more` : numbers.join(', '));

/**
 * context: { cases, suites, users, modules, canCreateModules } of the target project
 * target:  { suiteId, enhancement, module, moduleForAll, createModules }
 * rules:   { duplicates: 'update' | 'skip' | 'new', onlyValid }
 *
 * Adds to each draft:
 *   errors, review, notes   messages
 *   match, matchedBy        the test case it already exists as
 *   outcome                 'create' | 'update' | 'duplicate' | 'failed' | 'removed'
 *   data                    field values ready to save, with names replaced by IDs
 */
export function checkDrafts(drafts, context, target, rules) {
  const index = createIndex(context.cases);
  const modules = new Map(context.modules.map((m) => [plain(m), m]));
  const suites = new Map(context.suites.map((s) => [plain(s.name), s]));
  const users = new Map(context.users.flatMap((u) => [[lower(u.name), u], [lower(u.email), u]]));
  const ids = new Map(); // file ID → first row
  const contents = new Map(); // name and steps → first row
  const names = new Map(); // name → first row
  const used = new Map(); // existing case → first row
  const added = new Map(); // new modules, so "Payroll" and "payroll" become one

  return drafts.map((draft) => {
    if (draft.removed) return { ...draft, errors: [], outcome: 'removed', data: {} };
    const { values, steps } = draft;
    const errors = [];
    const review = [...draft.review];
    const notes = [...draft.notes];
    const data = {};

    const { match, by, several } = findExisting(values, index);
    const updating = !!match && rules.duplicates === 'update';
    const isNew = !match || rules.duplicates === 'new'; // only a new test case needs every required field
    if (several && rules.duplicates === 'update') errors.push(`${several} test cases in this project have this name. Add the ID of the one to update.`);

    // Repeated inside the file
    let repeats = null;
    const name = plain(values.name);
    const content = `${name}|${steps.map((s) => plain(s.action) + plain(s.expected)).join('|')}`;
    if (values.id && ids.has(lower(values.id))) repeats = `${values.id} is also in row ${ids.get(lower(values.id))}`;
    else if (name && !values.id && contents.has(content)) repeats = `Same name and steps as row ${contents.get(content)}`;
    else if (match && used.has(match.id)) repeats = `${match.id} is already matched to row ${used.get(match.id)}`;
    else if (name && names.has(name)) notes.push(`Row ${names.get(name)} has the same name but different content.`);
    if (values.id && !ids.has(lower(values.id))) ids.set(lower(values.id), draft.row);
    if (name && !contents.has(content)) contents.set(content, draft.row);
    if (name && !names.has(name)) names.set(name, draft.row);
    if (match && !used.has(match.id)) used.set(match.id, draft.row);

    TEXT_FIELDS.forEach((f) => { if (values[f]) data[f] = values[f]; });
    if (!values.name && isNew) errors.push('Test case name is missing');

    // Module
    const known = values.module && modules.get(plain(values.module));
    if (target.module && target.moduleForAll) data.module = target.module;
    else if (known) data.module = known;
    else if (values.module && target.createModules && context.canCreateModules) {
      if (!added.has(plain(values.module))) added.set(plain(values.module), values.module);
      data.module = added.get(plain(values.module));
    }
    else if (values.module && (isNew || updating)) errors.push(`Module “${values.module}” is not in Settings`);
    else if (target.module && !updating) data.module = target.module;
    else if (isNew) errors.push('Module is missing');

    VALUE_FIELDS.forEach((f) => {
      if (!values[f]) return;
      const value = knownValue(f, values[f]);
      if (value) data[f] = value;
      else review.push(`${FIELD[f].label} “${values[f]}” is not known here, so ${updating ? 'it will not change' : 'the default is used'}.`);
    });

    if (target.enhancement?.trim()) data.enhancement = target.enhancement.trim();
    if (target.suiteId) data.suiteId = target.suiteId;
    else if (values.suite) {
      const suite = suites.get(plain(values.suite));
      if (suite) data.suiteId = suite.id;
      else notes.push(`Suite “${values.suite}” was not found, so ${updating ? 'the suite will not change' : 'the test case will have no suite'}.`);
    }
    if (values.assignedTo) {
      const user = users.get(lower(values.assignedTo));
      if (user) data.assignedTo = user.id;
      else notes.push(`${values.assignedTo} is not an active member of this project, so ${updating ? 'the assignee will not change' : 'the test case will be unassigned'}.`);
    }

    // Steps
    const empty = steps.map((s, i) => (s.action.trim() ? 0 : i + 1)).filter(Boolean);
    if (empty.length) errors.push(steps.length === 1 ? 'There is a result but no action' : `Step ${list(empty)} has no action`);
    if (steps.length) {
      data.steps = steps.map((s, i) => {
        const before = updating ? match.steps[i] : undefined;
        // The app's Excel export has no actual results. A step that did not change keeps the one it has.
        const kept = before && plain(before.action) === plain(s.action) ? before.actual : '';
        return { ...before, id: before?.id || s.id, action: s.action, expected: s.expected, actual: s.actual || kept || '' };
      });
      const open = steps.map((s, i) => (s.expected.trim() ? 0 : i + 1)).filter(Boolean);
      if (open.length === steps.length) review.push('No step has an expected result.');
      else if (open.length && !draft.notes.some((n) => n.startsWith('One expected result'))) notes.push(`${open.length === 1 ? 'Step' : 'Steps'} ${list(open)} ${open.length === 1 ? 'has' : 'have'} no expected result.`);
    } else if (isNew) errors.push('Actions are missing');

    const custom = { ...draft.custom };
    if (values.id && !match) {
      custom[ORIGINAL_ID] = values.id;
      notes.push(`${values.id} is not in this project. A new ID is given and this one is kept as “${ORIGINAL_ID}”.`);
    }
    if (Object.keys(custom).length) data.customFields = { ...(updating ? match.customFields : {}), ...custom };

    let outcome = 'create';
    if (errors.length) outcome = 'failed';
    else if (rules.duplicates !== 'new' && repeats) outcome = 'duplicate';
    else if (match && rules.duplicates !== 'new') outcome = updating ? 'update' : 'duplicate';
    return { ...draft, errors, review, notes, match, matchedBy: by, repeats, outcome, data };
  });
}

export const isDuplicate = (r) => r.outcome !== 'removed' && !!(r.match || r.repeats);

/** Counts for the preview. Every record that was not removed is either valid or invalid. */
export function countRecords(records) {
  const kept = records.filter((r) => r.outcome !== 'removed');
  const of = (outcome) => records.filter((r) => r.outcome === outcome).length;
  return {
    total: records.length, kept: kept.length,
    valid: kept.length - of('failed'), invalid: of('failed'),
    review: kept.filter((r) => r.review.length && !r.errors.length).length,
    duplicates: kept.filter(isDuplicate).length,
    create: of('create'), update: of('update'), duplicate: of('duplicate'), failed: of('failed'), removed: of('removed'),
  };
}

/** Same kind of message → one line with the rows it affects. */
export function groupMessages(records, level) {
  const groups = new Map();
  records.filter((r) => r.outcome !== 'removed').forEach((r) => r[level].forEach((text) => {
    const kind = level === 'errors' ? text : text.replace(/“[^”]*”/g, '“…”').replace(/\d+/g, '#');
    if (!groups.has(kind)) groups.set(kind, { text, rows: [] });
    groups.get(kind).rows.push(r.row);
  }));
  return [...groups.values()].sort((a, b) => b.rows.length - a.rows.length);
}

export const rowList = (rows) => `${rows.length === 1 ? 'Row' : 'Rows'} ${list(rows)}`;
export const describeOutcome = (r) => ({
  create: 'New', update: `Updates ${r.match?.id}`, duplicate: r.repeats ? 'Repeated in the file, skipped' : `Exists as ${r.match?.id}, skipped`,
  failed: `${plural(r.errors.length, 'error')}`, removed: 'Removed',
}[r.outcome]);
