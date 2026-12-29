import { downloadBlob } from '../../utils/files';
import { exportCases, exportTable } from '../importExport';
import { IMPORT_FIELDS } from './fields';

/** Sample files people can start from. Any other layout works too. */

const label = (id) => IMPORT_FIELDS.find((f) => f.id === id).label;
const STEPS = '1. Open the sign-in page\n2. Enter a valid email and password\n3. Select Sign in';
const RESULTS = '1. The sign-in page is displayed\n2. Both fields accept the input\n3. The dashboard is displayed';
const SAMPLE = {
  id: '', name: 'Sign in with a valid account', module: 'Login', subModule: 'Sign in', scenario: 'A registered user signs in', importance: 'High', priority: 'P1',
  description: 'Checks that an active user can sign in.', preconditions: 'The account is active', testData: 'user@example.com', action: STEPS, expected: RESULTS, actual: '', status: 'Not Executed', assignedTo: '', environment: 'QA', comments: '',
};

const layout = (columns) => ({ columns: columns.map(([, heading]) => heading), row: Object.fromEntries(columns.map(([id, heading]) => [heading, SAMPLE[id]])) });
export const SAMPLE_LAYOUTS = [
  { value: 'standard', label: 'Standard, all columns', ...layout(Object.keys(SAMPLE).map((id) => [id, label(id)])) },
  { value: 'sheet', label: 'Same as the test case export', ...layout([['name', 'Summary'], ['preconditions', 'Precondition'], ['action', 'Step'], ['testData', 'Test Data'], ['expected', 'Expected Result']]) },
  { value: 'a', label: 'Name, steps and status', ...layout([['name', 'Test Case Name'], ['preconditions', 'Preconditions'], ['action', 'Actions'], ['expected', 'Expected Result'], ['status', 'Status']]) },
  { value: 'b', label: 'ID, scenario and module', ...layout([['id', 'Test Case ID'], ['scenario', 'Scenario'], ['action', 'Test Steps'], ['expected', 'Expected Result'], ['priority', 'Priority'], ['module', 'Module']]) },
  { value: 'c', label: 'Name, importance and test data', ...layout([['name', 'Name'], ['importance', 'Importance'], ['description', 'Description'], ['preconditions', 'Preconditions'], ['testData', 'Test Data'], ['action', 'Actions'], ['expected', 'Expected Result'], ['status', 'Status']]) },
];
export const SAMPLE_FORMATS = [['xlsx', 'Excel'], ['csv', 'CSV'], ['json', 'JSON'], ['docx', 'Word']];

/** A minimal Word document with one table. */
async function wordBlob({ columns, row }) {
  const { default: JSZip } = await import('jszip');
  const escape = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const cell = (text, bold) => `<w:tc><w:tcPr><w:tcW w:w="${Math.floor(14400 / columns.length)}" w:type="dxa"/></w:tcPr>${text.split('\n').map((l) => `<w:p><w:r>${bold ? '<w:rPr><w:b/></w:rPr>' : ''}<w:t xml:space="preserve">${escape(l)}</w:t></w:r></w:p>`).join('')}</w:tc>`;
  const border = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map((s) => `<w:${s} w:val="single" w:sz="4" w:space="0" w:color="999999"/>`).join('');
  const table = `<w:tbl><w:tblPr><w:tblW w:w="0" w:type="auto"/><w:tblBorders>${border}</w:tblBorders></w:tblPr><w:tblGrid>${columns.map(() => '<w:gridCol/>').join('')}</w:tblGrid><w:tr>${columns.map((c) => cell(c, true)).join('')}</w:tr><w:tr>${columns.map((c) => cell(row[c] || '')).join('')}</w:tr></w:tbl>`;
  const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const zip = new JSZip();
  zip.file('[Content_Types].xml', `${xml}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`);
  zip.file('_rels/.rels', `${xml}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`);
  zip.file('word/document.xml', `${xml}<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${table}<w:p/><w:sectPr><w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/><w:pgMar w:top="1000" w:right="1000" w:bottom="1000" w:left="1000" w:header="700" w:footer="700" w:gutter="0"/></w:sectPr></w:body></w:document>`);
  return zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
}

/** SAMPLE as a saved test case, with one record per step. */
function sampleCase() {
  const lines = (text) => text.split('\n').map((l) => l.replace(/^\d+\. /, ''));
  const results = lines(RESULTS);
  return { ...SAMPLE, steps: lines(STEPS).map((action, i) => ({ action, expected: results[i] })) };
}

export async function downloadSample(layoutId, format) {
  const chosen = SAMPLE_LAYOUTS.find((l) => l.value === layoutId);
  const filename = `test-cases-sample-${layoutId}`;
  if (format === 'json') { downloadBlob(new Blob([JSON.stringify([chosen.row], null, 2)], { type: 'application/json' }), `${filename}.json`); return; }
  if (format === 'docx') { downloadBlob(await wordBlob(chosen), `${filename}.docx`); return; }
  if (layoutId === 'sheet') { await exportCases([sampleCase()], { format, filename }); return; }
  await exportTable({ format, filename, title: 'Test cases', columns: chosen.columns.map((c) => ({ key: c, label: c })), rows: [chosen.row] });
}
