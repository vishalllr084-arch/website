import { uid } from '../../utils/format';
import { FIELD, plain } from './fields';
import { matchResults, splitSteps } from './steps';

/**
 * Turns table rows into draft test cases in the standard format. Drafts hold text only; names of
 * people, modules and suites are looked up later, in check.js.
 *
 * A draft is {
 *   key, row,            row number in the file
 *   values               text per field: id, name, module, … (see fields.js)
 *   steps                [{ id, action, expected, actual }]
 *   custom               { [name]: text }
 *   source               the original text, for AI formatting
 *   stepRows             true if the file has one row per step
 *   review, notes        [text]: uncertain matches, and information
 *   edited, removed
 * }
 */
const DETAILS = Object.keys(FIELD).filter((f) => !['action', 'expected', 'actual', 'stepNo'].includes(f));

export const newDraftStep = (values) => ({ id: uid(), action: '', expected: '', actual: '', ...values });

/** Tidies a name without changing what it says. */
export function tidyName(name) {
  let text = name.replace(/\s+/g, ' ').trim().replace(/^(?:\d{1,4}[.)]\s+)/, '').replace(/(?<!\.)\.$/, '');
  if (text.length > 8 && text === text.toUpperCase() && /[A-Z]{4}/.test(text) && text.includes(' ')) text = text.toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

const firstLine = (text) => {
  const line = text.split('\n')[0].trim();
  const sentence = line.match(/^.{10,}?[.!?](?=\s)/)?.[0] || line;
  return sentence.length > 120 ? `${sentence.slice(0, 117).trim()}...` : sentence;
};

/** Reads one row as { [field]: text, custom: { [name]: text } }. */
function readRow(row, mapping) {
  const out = { custom: {} };
  mapping.forEach(({ target, custom }, c) => {
    const text = row[c];
    if (!text || target === 'ignore') return;
    if (target === 'testData' && text === '—') return; // how the Excel export shows that there is none
    if (target === 'custom') { const name = custom.trim(); out.custom[name] = out.custom[name] ? `${out.custom[name]}\n${text}` : text; }
    else out[target] = out[target] ? `${out[target]}\n${text}` : text;
  });
  return out;
}

const hasStep = (r) => !!(r.action || r.expected || r.actual);

/** Does this row add a step to the test case above it? */
function continues(r, draft, startsBy) {
  if (!draft) return false;
  if (!startsBy.some((f) => r[f])) return true;
  // Some files repeat the ID and name on every step row.
  const sameId = r.id ? r.id === draft.values.id : !draft.values.id;
  const sameName = (r.name || r.scenario || '') === (draft.values.name || draft.values.scenario || '') || (r.id && !r.name && !r.scenario);
  if (!sameId || !sameName || !hasStep(r)) return false;
  if (r.stepNo) return Number(r.stepNo) > 1 || !draft.rows.some((d) => d.stepNo);
  return !!r.id && !draft.rows.some((d) => d.action === r.action);
}

/** smart: split and match steps, and tidy names. knownIds: IDs already in the project, whose names stay as they are. */
export function buildDrafts(table, headerRow, mapping, { smart, knownIds = new Set() }) {
  const targets = mapping.map((m) => m.target);
  const startsBy = targets.includes('name') || targets.includes('id') ? ['name', 'id'] : targets.includes('scenario') ? ['scenario'] : ['description'];
  const headings = (table.rows[headerRow] || []).map(plain).join('|');
  const drafts = [];
  for (let i = headerRow + 1; i < table.rows.length; i += 1) {
    const row = table.rows[i];
    const r = readRow(row, mapping);
    // Headings repeated further down, as in printed sheets.
    const repeated = headerRow >= 0 && row.map(plain).join('|') === headings;
    if (!repeated && (Object.keys(r).length > 1 || Object.keys(r.custom).length)) {
      const current = drafts.at(-1);
      if (continues(r, current, startsBy)) {
        current.rows.push(r);
        // Text that runs on in a row of its own.
        if (!hasStep(r)) DETAILS.forEach((f) => { if (r[f] && FIELD[f].long && r[f] !== current.values[f]) current.values[f] = [current.values[f], r[f]].filter(Boolean).join('\n'); });
      } else {
        // A module merged over several test cases has its value in the first row only.
        mapping.forEach(({ target }, c) => { if (['module', 'subModule', 'suite', 'enhancement', 'scenario', 'environment', 'assignedTo'].includes(target) && !r[target] && table.fill[`${i}:${c}`]) r[target] = table.fill[`${i}:${c}`]; });
        drafts.push({ key: `row-${i}`, row: table.numbers[i], values: Object.fromEntries(DETAILS.filter((f) => r[f]).map((f) => [f, r[f]])), custom: r.custom, rows: [r] });
      }
    }
  }
  return drafts.map((d) => finish(d, smart, knownIds.has(d.values.id?.toLowerCase())));
}

function finish({ rows, ...draft }, smart, exists) {
  const review = [];
  const notes = [];
  const values = { ...draft.values };
  const join = (f) => rows.map((r) => r[f]).filter(Boolean).join('\n');
  const source = { ...draft.values, action: join('action'), expected: join('expected'), actual: join('actual') };

  // One row per step: the file already says what belongs together.
  const stepRows = rows.length > 1 || !!rows[0].stepNo;
  let steps = [];
  if (stepRows || !smart) {
    rows.filter(hasStep).forEach((r) => {
      // A result without a step belongs to the step above it.
      if (!r.action && steps.length) ['expected', 'actual'].forEach((f) => { if (r[f]) steps.at(-1)[f] = [steps.at(-1)[f], r[f]].filter(Boolean).join('\n'); });
      else steps.push(newDraftStep({ action: r.action || '', expected: r.expected || '', actual: r.actual || '' }));
    });
  } else if (hasStep(rows[0])) {
    const { parts } = splitSteps(rows[0].action || '');
    steps = parts.map((p) => newDraftStep({ action: p.text }));
    if (!steps.length) steps = [newDraftStep({ expected: rows[0].expected || '', actual: rows[0].actual || '' })];
    else {
      ['expected', 'actual'].forEach((f) => {
        const matched = matchResults(steps, rows[0][f], f);
        steps = matched.steps;
        review.push(...matched.review);
        notes.push(...matched.notes);
      });
    }
  }

  if (!values.name && !exists) {
    const from = ['scenario', 'description'].find((f) => values[f]);
    if (from) {
      values.name = firstLine(values[from]);
      review.push(`The file has no name here, so it was taken from the ${FIELD[from].label.toLowerCase()}.`);
    }
  }
  if (smart && values.name && !exists) values.name = tidyName(values.name);
  return { ...draft, values, steps, source, stepRows, review, notes, edited: false, removed: false };
}
