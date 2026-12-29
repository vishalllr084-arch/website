import Papa from 'papaparse';
import { uniqueHeaders } from './mapping';
import { HEADINGS, plain } from './fields';

/**
 * File parsing: turns any supported file into tables of plain text. Nothing here knows about test
 * cases beyond recognizing a heading.
 *
 * A table is { name, rows: string[][], numbers: number[], fill, headerRow? }
 *   numbers  the row (or item) number each row has in the file, used in messages
 *   fill     values of merged cells for the rows they cover, by "row:column"
 *   headerRow  set when the parser already knows where the headings are
 */
export const IMPORT_FORMATS = ['xlsx', 'xls', 'csv', 'json', 'docx'];
export const MAX_IMPORT_MB = 20;
export const MAX_IMPORT_ROWS = 20000;
/** For the file picker. Extensions are checked again in checkFile(), because browsers report file types unreliably. */
export const ACCEPT = IMPORT_FORMATS.map((f) => `.${f}`).join(',');

const extension = (name) => name.split('.').pop().toLowerCase();

/** Returns why a file cannot be imported, or undefined. */
export function checkFile(file) {
  if (!IMPORT_FORMATS.includes(extension(file.name))) return `${file.name} is not a supported file. Choose an Excel, CSV, JSON or Word (.docx) file.`;
  if (!file.size) return `${file.name} is empty. Choose another file.`;
  if (file.size > MAX_IMPORT_MB * 1024 * 1024) return `${file.name} is larger than ${MAX_IMPORT_MB} MB. Split it into smaller files.`;
  return undefined;
}

const readBytes = (file, onProgress) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onprogress = (e) => { if (e.lengthComputable) onProgress(e.loaded / e.total); };
  reader.onload = () => resolve(reader.result);
  reader.onerror = () => reject(new Error(`${file.name} could not be read. It may be open in another program. Close it there and try again.`));
  reader.readAsArrayBuffer(file);
});

/* ---------- Excel ---------- */

const EXCEL_ERRORS = {
  password: 'This workbook is password protected. Remove the password in Excel and try again.',
  unreadable: 'This Excel file could not be read. Open it in Excel, save it again and retry.',
  slow: 'This workbook took too long to read. Save only the test cases in a new file and try again.',
};

function parseExcel(buffer) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./excel.worker.js', import.meta.url), { type: 'module' });
    const finish = (error, tables) => { clearTimeout(timer); worker.terminate(); if (error) reject(new Error(EXCEL_ERRORS[error] || EXCEL_ERRORS.unreadable)); else resolve(tables); };
    const timer = setTimeout(() => finish('slow'), 60_000);
    worker.onmessage = ({ data }) => finish(data.error, data.tables);
    worker.onerror = () => finish('unreadable');
    worker.postMessage({ buffer, maxRows: MAX_IMPORT_ROWS }, [buffer]);
  });
}

/* ---------- CSV ---------- */

function decode(buffer) {
  const head = new Uint8Array(buffer, 0, Math.min(2, buffer.byteLength));
  if (head[0] === 0xff && head[1] === 0xfe) return new TextDecoder('utf-16le').decode(buffer);
  if (head[0] === 0xfe && head[1] === 0xff) return new TextDecoder('utf-16be').decode(buffer);
  // Excel on Windows still saves plain CSV in the old Windows encoding.
  try { return new TextDecoder('utf-8', { fatal: true }).decode(buffer); } catch { return new TextDecoder('windows-1252').decode(buffer); }
}

// The app's CSV export puts ' before text that Excel would run as a formula.
const unguard = (v) => v.replace(/^'(?=[=+\-@\t\r])/, '');

function parseCsv(buffer) {
  const { data } = Papa.parse(decode(buffer), { skipEmptyLines: false });
  const rows = [];
  const numbers = [];
  data.forEach((cells, i) => {
    const texts = cells.map((v) => unguard(v.trim()));
    if (texts.some(Boolean)) { rows.push(texts); numbers.push(i + 1); }
  });
  return [{ name: 'File', rows, numbers, fill: {} }];
}

/* ---------- JSON ---------- */

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isRecordList = (v) => Array.isArray(v) && v.length > 0 && v.every(isObject);

function toText(value) {
  if (value == null) return '';
  if (Array.isArray(value)) {
    if (value.some((v) => v !== null && typeof v === 'object')) return JSON.stringify(value);
    return value.length > 1 ? value.map((v, i) => `${i + 1}. ${v}`).join('\n') : toText(value[0]);
  }
  return typeof value === 'object' ? JSON.stringify(value) : String(value).trim();
}

/** { a: { b: 1 } } → [['a b', 1]]. Lists stay as they are. */
const flatten = (object, prefix = '') => Object.entries(object).flatMap(([key, value]) => {
  const name = prefix ? `${prefix} ${key}` : key;
  return isObject(value) && Object.keys(value).length ? flatten(value, name) : [[name, value]];
});

function findLists(value, name, depth = 0) {
  if (isRecordList(value)) return [{ name, list: value }];
  if (!isObject(value) || depth > 4) return [];
  return Object.entries(value).flatMap(([key, v]) => findLists(v, key, depth + 1));
}

function listToTable({ name, list }) {
  const records = list.map((r) => new Map(flatten(r)));
  // Steps written as a list of objects become one row per step.
  const nested = [...new Set(records.flatMap((r) => [...r].filter(([, v]) => isRecordList(v)).map(([k]) => k)))];
  const stepsKey = nested.find((k) => /step|action/i.test(k)) || (nested.length === 1 ? nested[0] : undefined);
  const headers = [];
  const add = (h) => { if (!headers.includes(h)) headers.push(h); };
  const STEP_NO = 'Step No';
  records.forEach((r) => r.forEach((value, key) => {
    if (key !== stepsKey) { add(key); return; }
    add(STEP_NO);
    if (isRecordList(value)) value.forEach((s) => flatten(s).forEach(([k]) => add(HEADINGS.get(plain(k)) === 'stepNo' ? STEP_NO : k)));
    else add(key);
  }));
  const rows = [headers];
  const numbers = [0];
  records.forEach((record, i) => {
    const steps = isRecordList(record.get(stepsKey)) ? record.get(stepsKey) : [null];
    steps.forEach((step, n) => {
      const cells = new Map(n === 0 ? [...record].filter(([k, v]) => k !== stepsKey || !isRecordList(v)) : []);
      if (step) {
        cells.set(STEP_NO, n + 1);
        flatten(step).forEach(([k, v]) => { if (HEADINGS.get(plain(k)) !== 'stepNo') cells.set(k, cells.has(k) ? `${toText(cells.get(k))}\n${toText(v)}` : v); });
      }
      const texts = headers.map((h) => toText(cells.get(h)));
      if (texts.some(Boolean)) { rows.push(texts); numbers.push(i + 1); }
    });
  });
  return { name, rows, numbers, fill: {}, headerRow: 0 };
}

function parseJson(buffer) {
  let data;
  try { data = JSON.parse(decode(buffer)); } catch (e) { throw new Error(`This file is not valid JSON: ${e.message}`, { cause: e }); }
  let lists = findLists(data, 'Records');
  if (!lists.length && isObject(data)) lists = [{ name: 'Records', list: Object.values(data).length && Object.values(data).every(isObject) ? Object.values(data) : [data] }];
  if (!lists.length) throw new Error('No records were found. The JSON file should contain a list of test cases.');
  return lists.sort((a, b) => b.list.length - a.list.length).map(listToTable);
}

/* ---------- Word ---------- */

/** Text of an HTML node, one line per paragraph and list item. Numbered lists keep their numbers. */
function nodeText(node) {
  const lines = [];
  const walk = (el) => {
    if (el.nodeType === 3) { lines[lines.length - 1] = (lines.at(-1) ?? '') + el.textContent; if (!lines.length) lines.push(el.textContent); return; }
    if (el.nodeName === 'BR') { lines.push(''); return; }
    const block = /^(P|LI|H[1-6]|DIV)$/.test(el.nodeName);
    if (block) lines.push(el.nodeName === 'LI' && el.parentNode.nodeName === 'OL' ? `${[...el.parentNode.children].indexOf(el) + 1}. ` : '');
    el.childNodes.forEach(walk);
    if (block) lines.push('');
  };
  if (/^(TD|TH)$/.test(node.nodeName)) { lines.push(''); node.childNodes.forEach(walk); } else walk(node);
  return lines.map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');
}

function tableToGrid(table) {
  const grid = [];
  const fill = {};
  [...table.rows].forEach((tr, r) => {
    grid[r] ||= [];
    let c = 0;
    [...tr.cells].forEach((cell) => {
      while (grid[r][c] !== undefined) c += 1;
      const text = nodeText(cell);
      for (let y = 0; y < cell.rowSpan; y += 1) {
        for (let x = 0; x < cell.colSpan; x += 1) {
          (grid[r + y] ||= [])[c + x] = x || y ? '' : text;
          if (y && !x && text) fill[`${r + y}:${c}`] = text;
        }
      }
      c += cell.colSpan;
    });
  });
  const width = Math.max(0, ...grid.map((row) => row.length));
  return { rows: grid.slice(0, table.rows.length).map((row) => Array.from({ length: width }, (_, i) => row[i] ?? '')), fill };
}

const fieldOf = (text) => HEADINGS.get(plain(text.replace(/[:：]\s*$/, '')));
const headingCount = (row) => row.filter((c) => c && fieldOf(c)).length;

/**
 * A form lists one test case with labels in the first column and values beside them, and may end with a table of steps.
 * Returns the records as [label, value] maps with step rows, or null when the grid is not a form.
 */
function readForm(rows) {
  const labels = rows.filter((r) => r[0] && fieldOf(r[0]) && r.slice(1).some(Boolean) && headingCount(r.filter(Boolean)) < 3);
  if (labels.length < 2 || headingCount(rows[0].filter(Boolean)) >= 3) return null;
  const records = [];
  let steps = null; // headings of the step table we are in
  rows.forEach((row, i) => {
    const filled = row.filter(Boolean);
    if (!filled.length) return;
    if (headingCount(filled) >= 2 && filled.some((c) => fieldOf(c) === 'action') && filled.length === headingCount(filled)) { steps = row; return; }
    const field = fieldOf(row[0]);
    const startsNew = (field === 'id' || field === 'name') && records.at(-1)?.cells.has(row[0].replace(/[:：]\s*$/, ''));
    if (steps && !(field && field !== 'action' && !/^\d/.test(row[0]) && filled.length === 2)) {
      if (!records.length) records.push({ cells: new Map(), steps: [], row: i });
      records.at(-1).steps.push(new Map(steps.map((h, c) => [h, row[c]]).filter(([h]) => h)));
      return;
    }
    steps = null;
    if (!records.length || startsNew) records.push({ cells: new Map(), steps: [], row: i });
    // Two label and value pairs can share a row.
    for (let c = 0; c < row.length; c += 1) {
      if (!row[c]) continue;
      const next = row.findIndex((v, n) => n > c && v);
      if (next < 0) break;
      records.at(-1).cells.set(row[c].replace(/[:：]\s*$/, ''), row[next]);
      c = next;
    }
  });
  return records;
}

/** Records with labels → one table with a heading row. */
function recordsToTable(name, records) {
  const headers = [];
  const add = (h) => { if (!headers.includes(h)) headers.push(h); };
  records.forEach((r) => { r.cells.forEach((_, h) => add(h)); r.steps.forEach((s) => s.forEach((_, h) => add(h))); });
  const rows = [headers];
  const numbers = [0];
  records.forEach((r, i) => {
    (r.steps.length ? r.steps : [new Map()]).forEach((step, n) => {
      rows.push(headers.map((h) => step.get(h) || (n === 0 && r.cells.get(h)) || ''));
      numbers.push(i + 1);
    });
  });
  return { name, rows, numbers, fill: {}, headerRow: 0 };
}

const LABEL_LINE = /^([^:：]{2,40})[:：]\s*(.*)$/s;

/** "Test Case Name: Sign in" written as normal paragraphs. */
function readParagraphs(blocks) {
  const records = [];
  let label = null;
  blocks.forEach((text) => text.split('\n').forEach((line) => {
    const match = line.match(LABEL_LINE);
    const field = match && fieldOf(match[1]);
    if (field) {
      label = match[1].trim();
      const seen = records.at(-1)?.cells.has(label);
      if (!records.length || (seen && ['id', 'name', 'scenario'].includes(field))) records.push({ cells: new Map(), steps: [] });
      const { cells } = records.at(-1);
      cells.set(label, [cells.get(label), match[2].trim()].filter(Boolean).join('\n'));
    } else if (label && line) {
      const { cells } = records.at(-1);
      cells.set(label, [cells.get(label), line].filter(Boolean).join('\n'));
    }
  }));
  return records.filter((r) => r.cells.size >= 2);
}

async function parseWord(buffer) {
  const { default: mammoth } = await import('mammoth');
  let html;
  try { html = (await mammoth.convertToHtml({ arrayBuffer: buffer }, { convertImage: mammoth.images.imgElement(async () => ({ src: '' })) })).value; } catch (e) { throw new Error('This Word file could not be read. Open it in Word, save it again as .docx and retry.', { cause: e }); }
  // Parsed as an inert document: nothing in it loads or runs.
  const { body } = new DOMParser().parseFromString(html, 'text/html');
  const tables = [];
  let forms = [];
  [...body.querySelectorAll('table')].filter((t) => !t.parentElement.closest('table')).forEach((el) => {
    const { rows, fill } = tableToGrid(el);
    if (!rows.length) return;
    const form = readForm(rows);
    if (form) { forms.push(...form); return; }
    const fields = rows[0].map(fieldOf);
    // A table of steps below a form belongs to the test case above it.
    if (forms.length && fields.includes('action') && !fields.includes('name') && !fields.includes('id') && !fields.includes('scenario')) {
      rows.slice(1).forEach((row) => forms.at(-1).steps.push(new Map(rows[0].map((h, c) => [h, row[c]]).filter(([h]) => h))));
      return;
    }
    // Word documents often repeat the same table once per section.
    const same = tables.find((t) => t.rows[0].map(plain).join() === rows[0].map(plain).join());
    if (!same) { tables.push({ name: `Table ${tables.length + 1}`, rows, numbers: rows.map((_, i) => i + 1), fill }); return; }
    const offset = same.rows.length - 1;
    Object.entries(fill).forEach(([k, v]) => { const [r, c] = k.split(':').map(Number); same.fill[`${r + offset}:${c}`] = v; });
    rows.slice(1).forEach((row) => { same.rows.push(row); same.numbers.push(same.numbers.length + 1); });
  });
  if (forms.length) tables.unshift(recordsToTable('Test cases', forms));
  if (!tables.length) {
    const blocks = [...body.children].flatMap((el) => (/^(OL|UL)$/.test(el.nodeName) ? [...el.children] : [el])).map(nodeText).filter(Boolean);
    forms = readParagraphs(blocks);
    if (forms.length) tables.push(recordsToTable('Test cases', forms));
  }
  if (!tables.length) throw new Error('No test cases were found in this Word file. Use a table with column names, or labels such as “Test Case Name:”.');
  return tables;
}

/* ---------- Entry point ---------- */

const PARSERS = { xlsx: parseExcel, xls: parseExcel, csv: parseCsv, json: parseJson, docx: parseWord };

/** onProgress(share, label) is called with 0 to 1. */
export async function parseFile(file, onProgress = () => {}) {
  const problem = checkFile(file);
  if (problem) throw new Error(problem);
  onProgress(0.05, 'Uploading the file');
  const buffer = await readBytes(file, (share) => onProgress(0.05 + share * 0.5, 'Uploading the file'));
  onProgress(0.6, 'Reading the contents');
  await new Promise((r) => setTimeout(r, 0)); // let the progress bar paint
  let tables = (await PARSERS[extension(file.name)](buffer)).filter((t) => t.rows.length);
  // A sheet can hold a form too.
  tables = tables.map((t) => {
    const form = t.headerRow == null && headingCount(t.rows[0]) < 3 && !t.rows.slice(0, 15).some((r) => headingCount(r) >= 3 && r.some((c) => ['name', 'id', 'scenario'].includes(fieldOf(c)))) && readForm(t.rows);
    return form ? recordsToTable(t.name, form) : t;
  });
  if (!tables.length) throw new Error('This file has no data in it. Choose another file.');
  const long = tables.find((t) => t.rows.length > MAX_IMPORT_ROWS);
  if (long) throw new Error(`${long.name} has more than ${MAX_IMPORT_ROWS.toLocaleString()} rows. Split it into smaller files.`);
  onProgress(1, 'Done');
  return { name: file.name, size: file.size, tables: tables.map((t) => (t.headerRow === 0 ? { ...t, rows: [uniqueHeaders(t.rows[0]), ...t.rows.slice(1)] } : t)) };
}
