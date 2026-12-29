import { read, utils } from 'xlsx';

/**
 * Reads .xlsx and .xls with SheetJS. It runs in a worker that is thrown away after each file: a big
 * workbook does not freeze the page, and a damaged or malicious one cannot reach the app. Only plain
 * text leaves this file.
 */
function readSheet(sheet, name, maxRows) {
  const range = utils.decode_range(sheet['!ref']);
  // Start at A1 even if the data starts lower, so row numbers match what people see in Excel.
  range.s = { r: 0, c: 0 };
  if (range.e.r + 1 > maxRows * 2) range.e.r = maxRows * 2; // sheets formatted down to the last row
  const all = utils.sheet_to_json(sheet, { header: 1, raw: false, defval: '', blankrows: true, range, dateNF: 'yyyy-mm-dd' });
  const rows = [];
  const numbers = [];
  const at = new Map(); // sheet row → index in rows
  all.forEach((cells, r) => {
    const texts = cells.map((v) => String(v ?? '').trim());
    if (!texts.some(Boolean)) return;
    at.set(r, rows.length);
    rows.push(texts);
    numbers.push(r + 1);
  });
  // A merged cell has its value in the first row only. Remember it for the rows it covers.
  const fill = {};
  (sheet['!merges'] || []).forEach(({ s, e }) => {
    const value = rows[at.get(s.r)]?.[s.c];
    if (!value || e.r === s.r) return;
    for (let r = s.r + 1; r <= Math.min(e.r, range.e.r); r += 1) if (at.has(r)) fill[`${at.get(r)}:${s.c}`] = value;
  });
  return { name, rows, numbers, fill };
}

self.onmessage = ({ data: { buffer, maxRows } }) => {
  try {
    const book = read(buffer, { cellDates: true, cellFormula: false, cellHTML: false, bookVBA: false });
    const tables = book.SheetNames.filter((n) => book.Sheets[n]?.['!ref']).map((n) => readSheet(book.Sheets[n], n, maxRows));
    self.postMessage({ tables });
  } catch (e) {
    self.postMessage({ error: /password|encrypt/i.test(e.message) ? 'password' : 'unreadable' });
  }
};
