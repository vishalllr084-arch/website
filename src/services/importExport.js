import Papa from 'papaparse';
import { downloadBlob } from '../utils/files';

// Spreadsheet libraries are large, so they load only when someone exports.
const loadExcel = async () => (await import('exceljs')).default;

// A text cell starting with one of these would run as a formula when the CSV is opened in Excel.
const guard = (v) => (typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? `'${v}` : v);

const downloadBook = async (book, filename) => downloadBlob(new Blob([await book.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `${filename}.xlsx`);

/** The built-in PDF fonts cover Latin text only, so other punctuation is simplified. */
export const pdfText = (v) => String(v ?? '').replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/[–—−]/g, '-').replace(/…/g, '...').replace(/→/g, '->').replace(/≥/g, '>=').replace(/≤/g, '<=');

/** columns: [{ key, label, percent? }], rows: plain objects. format: 'csv' | 'xlsx' | 'pdf' */
export async function exportTable({ format, filename, title, subtitle, columns, rows }) {
  if (format === 'csv') {
    const csv = Papa.unparse({ fields: columns.map((c) => c.label), data: rows.map((r) => columns.map((c) => guard(r[c.key] ?? ''))) });
    downloadBlob(new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' }), `${filename}.csv`); // BOM: Excel needs it to read UTF-8
    return;
  }
  if (format === 'xlsx') {
    const ExcelJS = await loadExcel();
    const book = new ExcelJS.Workbook();
    const sheet = book.addWorksheet((title || 'Export').replace(/[\\/*?:[\]]/g, ' ').slice(0, 31), { views: [{ state: 'frozen', ySplit: 1 }] });
    sheet.columns = columns.map((c) => ({
      header: c.label, key: c.key,
      width: Math.min(50, Math.max(c.label.length + 2, ...rows.slice(0, 200).map((r) => String(r[c.key] ?? '').length + 2))),
    }));
    rows.forEach((r) => sheet.addRow(r));
    sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0B6477' } };
    sheet.eachRow((row) => { row.alignment = { vertical: 'top', wrapText: true }; });
    sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: columns.length } };
    await downloadBook(book, filename);
    return;
  }
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const doc = new jsPDF({ orientation: 'landscape' });
  doc.setFontSize(16);
  doc.text(title, 14, 16);
  doc.setFontSize(9);
  doc.setTextColor(90);
  doc.text(subtitle || '', 14, 22);
  autoTable(doc, {
    startY: 27, head: [columns.map((c) => c.label)],
    body: rows.map((r) => columns.map((c) => (c.percent && r[c.key] != null ? `${r[c.key]}%` : pdfText(r[c.key])))),
    styles: { fontSize: 8 }, headStyles: { fillColor: [11, 100, 119] },
  });
  doc.save(`${filename}.pdf`);
}

/* ---------- Test cases ----------
   The team's test case sheet: one row per step. The details of a test case are in its first row, and in
   Excel they are merged over its steps. */

const MIDDLE = { vertical: 'middle', horizontal: 'left', wrapText: true };
const CENTER = { vertical: 'middle', horizontal: 'center', wrapText: true };
const TOP = { vertical: 'top', horizontal: 'left', wrapText: true };
// perStep columns have a value in every row. The others describe the whole test case.
const SHEET_COLUMNS = [
  { label: 'Summary', width: 40, align: MIDDLE, value: (c) => c.name },
  { label: 'Precondition', width: 36, align: MIDDLE, value: (c) => c.preconditions },
  { label: 'Step', width: 42, align: TOP, perStep: true, value: (s) => s.action },
  { label: 'Test Data', width: 30, align: CENTER, value: (c) => c.testData || '—' },
  { label: 'Expected Result', width: 55, align: TOP, perStep: true, value: (s) => s.expected },
];
const stepsOf = (c) => (c.steps.length ? c.steps : [{ action: '', expected: '' }]);
/** One list of cell values per step. */
const sheetRows = (c) => stepsOf(c).map((s, i) => SHEET_COLUMNS.map((col) => (col.perStep ? col.value(s) : i === 0 ? col.value(c) : null)));

const SHEET_FONT = { name: 'Cambria', size: 10 };
const LINE_HEIGHT = 13;
const MAX_ROW_HEIGHT = 409; // Excel's limit
const EDGE = { style: 'thin', color: { argb: 'FF000000' } };
const BORDER = { top: EDGE, left: EDGE, bottom: EDGE, right: EDGE };

/** Lines a text takes in a column. Excel does not size rows for merged cells, so the heights are set here. */
function countLines(text, width) {
  return String(text ?? '').split('\n').reduce((total, line) => {
    let lines = 1;
    let used = 0;
    line.split(' ').forEach((word) => {
      if (used && used + 1 + word.length > width) { lines += 1; used = 0; }
      used += (used ? 1 : 0) + word.length;
      if (used > width) { lines += Math.ceil(used / width) - 1; used = used % width || width; }
    });
    return total + lines;
  }, 0);
}

export function buildCaseBook(ExcelJS, cases) {
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet('Test cases', { views: [{ state: 'frozen', ySplit: 1 }] });
  sheet.columns = SHEET_COLUMNS.map((c) => ({ header: c.label, width: c.width }));
  sheet.getRow(1).eachCell((cell) => {
    cell.font = { ...SHEET_FONT, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF4F81BD' } };
    cell.alignment = CENTER;
    cell.border = BORDER;
  });
  sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: SHEET_COLUMNS.length } };

  cases.forEach((c) => {
    const rows = sheetRows(c);
    const first = sheet.rowCount + 1;
    const last = first + rows.length - 1;
    const lines = rows.map((values) => {
      sheet.addRow(values).eachCell({ includeEmpty: true }, (cell, n) => { cell.font = SHEET_FONT; cell.alignment = SHEET_COLUMNS[n - 1].align; cell.border = BORDER; });
      return Math.max(...SHEET_COLUMNS.map((col, n) => (col.perStep ? countLines(values[n], col.width) : 1)));
    });
    // Details that need more room than the steps give them: share the extra lines between the rows.
    const needed = Math.max(...SHEET_COLUMNS.filter((col) => !col.perStep).map((col) => countLines(col.value(c), col.width)));
    const extra = Math.max(0, needed - lines.reduce((a, b) => a + b, 0)) / rows.length;
    lines.forEach((n, i) => { sheet.getRow(first + i).height = Math.min(MAX_ROW_HEIGHT, (n + extra) * LINE_HEIGHT + 2); });
    if (last > first) SHEET_COLUMNS.forEach((col, n) => { if (!col.perStep) sheet.mergeCells(first, n + 1, last, n + 1); });
  });
  return book;
}

/** Removes characters Windows does not allow in file names, and keeps the name short enough for its path limit. */
export function safeFileName(text) {
  const name = text.replace(/[\\/:*?"<>|\p{Cc}]+/gu, ' ').replace(/\s+/g, ' ');
  return [...name].slice(0, 70).join('').replace(/[. ]+$/, '').trim() || 'test-cases';
}
const caseFileName = (c) => safeFileName(`${c.id} - ${c.name}`);

/** One test case in an Excel file of its own. */
export const exportCase = async (c) => downloadBook(buildCaseBook(await loadExcel(), [c]), caseFileName(c));

/** A ZIP file with one folder per test case, and the Excel file of the test case in it. */
async function exportCaseFolders(cases, filename) {
  const [ExcelJS, { default: JSZip }] = await Promise.all([loadExcel(), import('jszip')]);
  const zip = new JSZip();
  for (const c of cases) {
    const name = caseFileName(c);
    zip.file(`${name}/${name}.xlsx`, await buildCaseBook(ExcelJS, [c]).xlsx.writeBuffer());
  }
  downloadBlob(await zip.generateAsync({ type: 'blob' }), `${filename}.zip`);
}

/** format: 'xlsx' | 'csv' for one file with every test case, 'folders' for a folder per test case. */
export async function exportCases(cases, { format, filename: wanted = 'test-cases' }) {
  const filename = safeFileName(wanted);
  if (format === 'folders') { await exportCaseFolders(cases, filename); return; }
  if (format === 'xlsx') { await downloadBook(buildCaseBook(await loadExcel(), cases), filename); return; }
  await exportTable({ format, filename, title: 'Test cases', columns: SHEET_COLUMNS.map((c, i) => ({ key: i, label: c.label })), rows: cases.flatMap(sheetRows) });
}
