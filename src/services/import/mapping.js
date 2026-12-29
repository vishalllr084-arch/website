import { CASE_STATUSES } from '../../utils/constants';
import { HEADINGS, IMPORT_FIELDS, isNotNeeded, knownValue, plain } from './fields';

/**
 * Column mapping: decides which app field each uploaded column belongs to.
 * A mapping is a list with one entry per column:
 *   { header, target, custom, match }
 *   target  a field id, 'custom' (kept as an additional field named `custom`) or 'ignore'
 *   match   'exact' | 'likely' | 'unknown' | 'unneeded' | 'saved' | 'manual', how sure the match is
 */

export const columnName = (index) => {
  let name = '';
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
  return name;
};

/** Names every column, and makes repeated names different. */
export function uniqueHeaders(cells) {
  const seen = new Map();
  return cells.map((cell, i) => {
    const name = cell.replace(/\s+/g, ' ').trim() || `Column ${columnName(i)}`;
    const count = (seen.get(name) || 0) + 1;
    seen.set(name, count);
    return count > 1 ? `${name} (${count})` : name;
  });
}

/** The row that looks most like column names, searched in the first 15 rows. -1: the file has none. */
export function findHeaderRow(table) {
  if (table.headerRow != null) return table.headerRow;
  let best = 0;
  let bestScore = 0;
  table.rows.slice(0, 15).forEach((row, i) => {
    const score = row.filter((c) => c.length <= 60 && (HEADINGS.has(plain(c)) || isNotNeeded(c))).length;
    if (score > bestScore) { best = i; bestScore = score; }
  });
  if (bestScore) return best;
  const wide = table.rows.findIndex((r) => r.filter(Boolean).length > 1);
  return Math.max(0, wide);
}

export function getHeaders(table, headerRow) {
  const width = Math.max(0, ...table.rows.map((r) => r.length));
  const cells = Array.from({ length: width }, (_, i) => table.rows[headerRow]?.[i] || '');
  return uniqueHeaders(cells);
}

/** Different values of a column, for the preview beside it. */
export function sampleValues(table, headerRow, column, count = 3) {
  const values = new Set();
  for (let r = headerRow + 1; r < table.rows.length && values.size < count; r += 1) if (table.rows[r][column]) values.add(table.rows[r][column]);
  return [...values];
}

const words = (text) => text.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean).map((w) => (w.length > 3 ? w.replace(/s$/, '') : w));
// Words that say nothing about what a column holds.
const FILLER = new Set(['the', 'a', 'an', 'of', 'to', 'be', 'is', 'in', 'for', 'and', 'or', 'what', 'qa', 'this']);
const VAGUE = new Set(['test', 'case', 'no', 'number', 'name', 'result']);
const NAME_WORDS = IMPORT_FIELDS.flatMap((f) => [f.label, ...f.names].map((n) => ({ id: f.id, words: words(n) })));

/** 0 to 1: how much a heading resembles any known name of each field. */
function similarity(header) {
  const own = words(header).filter((w) => !FILLER.has(w));
  const scores = {};
  if (!own.length) return scores;
  NAME_WORDS.forEach(({ id, words: known }) => {
    const shared = own.filter((w) => known.includes(w)).length;
    // "Test" and "case" appear in most headings, so they prove nothing on their own.
    if (!own.some((w) => known.includes(w) && !VAGUE.has(w))) return;
    scores[id] = Math.max(scores[id] || 0, (2 * shared) / (own.length + known.length));
  });
  return scores;
}

const share = (values, test) => (values.length ? values.filter(test).length / values.length : 0);
const LOOKS_LIKE_ID = /^[A-Z]{1,10}[-_ .]?\d[\w.-]*$/i;

/** customNames: additional fields the project already has. */
export function autoMap(headers, table, headerRow, customNames = []) {
  const taken = new Set();
  const candidates = [];
  headers.forEach((header, column) => {
    const values = [];
    for (let r = headerRow + 1; r < table.rows.length && values.length < 40; r += 1) if (table.rows[r][column]) values.push(table.rows[r][column]);
    if (isNotNeeded(header)) return;
    // Repeated names were numbered: "Notes (2)" is still "Notes". JSON names can be nested: "steps action".
    const bare = header.replace(/ \(\d+\)$/, '');
    let exact = HEADINGS.get(plain(bare));
    if (exact === 'name' && plain(bare) === 'testcase' && share(values, (v) => LOOKS_LIKE_ID.test(v) || /^\d+$/.test(v)) > 0.7) exact = 'id';
    if (exact === 'status' && /result|outcome/i.test(bare) && share(values, (v) => knownValue('status', v)) < 0.5 && values.length) exact = 'actual';
    if (exact === 'action' && /^steps?$/.test(plain(bare)) && share(values, (v) => /^\d+$/.test(v)) > 0.7) exact = 'stepNo';
    if (exact) candidates.push({ column, id: exact, score: 2, match: 'exact' });
    Object.entries(similarity(bare)).forEach(([id, score]) => { if (score >= 0.6) candidates.push({ column, id, score, match: 'likely' }); });
    // The heading says nothing, but the values do. One-letter and number codes are too vague for this.
    const telling = values.filter((v) => v.length > 1);
    if (!exact && telling.length > 1) {
      if (share(telling, (v) => knownValue('status', v) && CASE_STATUSES.includes(knownValue('status', v))) > 0.8) candidates.push({ column, id: 'status', score: 0.5, match: 'likely' });
      if (share(telling, (v) => /^P[0-3]$/i.test(v)) > 0.8) candidates.push({ column, id: 'priority', score: 0.5, match: 'likely' });
    }
  });
  const mapping = headers.map((header) => ({ header, target: 'ignore', custom: header, match: isNotNeeded(header) ? 'unneeded' : 'unknown' }));
  candidates.sort((a, b) => b.score - a.score || a.column - b.column).forEach(({ column, id, match }) => {
    if (taken.has(id) || mapping[column].target !== 'ignore') return;
    taken.add(id);
    mapping[column] = { ...mapping[column], target: id, match };
  });
  return mapping.map((m) => {
    const custom = m.target === 'ignore' && customNames.find((n) => plain(n) === plain(m.header));
    return custom ? { ...m, target: 'custom', custom, match: 'exact' } : m;
  });
}

/* ---------- Saved mappings ---------- */

export const toSavedColumns = (mapping) => mapping.map(({ header, target, custom }) => ({ header, target, custom }));

/** Applies a saved mapping by heading. Columns it does not know keep their automatic match. */
export function applySaved(saved, mapping) {
  const known = new Map(saved.columns.map((c) => [plain(c.header), c]));
  return mapping.map((m) => {
    const c = known.get(plain(m.header));
    return c ? { ...m, target: c.target, custom: c.custom || m.header, match: 'saved' } : m;
  });
}

/** The saved mapping made for a file with the same columns, if there is one. */
export function findSaved(list, headers) {
  const names = new Set(headers.map(plain));
  return [...list].reverse().find((s) => {
    const own = s.columns.map((c) => plain(c.header));
    return own.length === names.size && own.every((h) => names.has(h));
  });
}

/** Problems that make a mapping unusable, or worth a second look. */
export function checkMapping(mapping) {
  const targets = mapping.map((m) => m.target);
  const has = (id) => targets.includes(id);
  const errors = [];
  const notes = [];
  if (!has('name') && !has('scenario') && !has('description') && !has('id')) errors.push('Choose the column that holds the test case name.');
  if (mapping.some((m) => m.target === 'custom' && !m.custom.trim())) errors.push('Give every additional field a name.');
  IMPORT_FIELDS.forEach((f) => {
    if (targets.filter((t) => t === f.id).length < 2) return;
    if (f.long) notes.push(`Several columns go into ${f.label}. Their text is joined.`);
    else errors.push(`Only one column can be the ${f.label}.`);
  });
  if (!errors.length && !has('name')) notes.push(`No column is matched to Test Case Name, so names are taken from the ${has('scenario') ? 'test scenario' : has('description') ? 'description' : 'ID'}.`);
  if (!has('action')) notes.push('No column is matched to Actions. New test cases need at least one step.');
  return { errors, notes };
}
