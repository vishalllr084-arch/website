import { downloadBlob } from '../../utils/files';
import { exportCases, exportTable } from '../importExport';
import { FIELD } from './fields';

/**
 * Sample files people can start from. Any other layout works too.
 * Each layout has test cases of its own, about modules that a new installation starts with. Steps are [action, expected result].
 */
const SIGN_IN = [
  {
    name: 'Sign in with a valid account', module: 'Login', subModule: 'Sign in', scenario: 'A registered user signs in', importance: 'Critical', priority: 'P0',
    description: 'Checks that an active user can sign in.', preconditions: 'The account is active', testData: 'user@example.com', status: 'Not Executed', environment: 'QA',
    steps: [['Open the sign-in page', 'The sign-in page is displayed'], ['Enter a valid email and password', 'Both fields accept the input'], ['Select Sign in', 'The dashboard is displayed']],
  },
  {
    name: 'Sign in with a wrong password', module: 'Login', subModule: 'Sign in', scenario: 'A registered user mistypes the password', importance: 'High', priority: 'P1',
    description: 'Checks that a wrong password is refused.', preconditions: 'The account is active', testData: 'user@example.com with the password Wrong-1', actual: '1. As expected\n2. The message is shown', status: 'Pass', environment: 'QA', comments: 'Repeat this in a private window.',
    steps: [['Enter the email and a wrong password', 'Both fields accept the input'], ['Select Sign in', 'A message says that the email or password is wrong']],
  },
  {
    name: 'Reset a forgotten password', module: 'Login', subModule: 'Password reset', scenario: 'A user cannot remember the password', importance: 'Medium', priority: 'P2',
    description: 'Checks that a user can choose a new password.', preconditions: 'The user can read their email', testData: 'user@example.com', status: 'Not Executed', environment: 'Staging',
    steps: [['Select Forgot password on the sign-in page', 'A field for the email is displayed'], ['Enter the email and select Send', 'An email with a link arrives'], ['Open the link and save a new password', 'The user can sign in with the new password']],
  },
];
const SCHEDULING = [
  {
    name: 'Publish the schedule of next week', preconditions: 'A manager is signed in, and next week has shifts', testData: '5 shifts for 3 employees',
    steps: [['Open the schedule of next week', 'The five shifts are displayed as drafts'], ['Select Publish', 'A question asks to confirm'], ['Confirm', 'The shifts are published, and the three employees are notified']],
  },
  {
    name: 'Swap a shift with a colleague', preconditions: 'Both employees have a published shift', testData: 'Monday, 09:00 to 17:00',
    steps: [['Open the shift and select Swap', 'The colleagues who can take the shift are listed'], ['Choose a colleague and send the request', 'The shift is marked as waiting for approval']],
  },
];
const LABOR = [
  {
    name: 'Warn about overtime', preconditions: 'An employee is scheduled for 38 hours this week', status: 'Pass',
    steps: [['Add a shift of four hours for the employee', 'A warning says that the week has 42 hours'], ['Save the shift', 'The two hours of overtime are marked']],
  },
  {
    name: 'End a break too early', preconditions: 'The minimum break is 30 minutes', status: 'Fail',
    steps: [['Start a break', 'The break time is running'], ['End the break after ten minutes', 'A message says that 20 minutes are left']],
  },
  {
    name: 'Show the labor cost of a day', preconditions: 'The day has shifts, and every employee has an hourly rate', status: 'Not Executed',
    steps: [['Open the day in Labor Management', 'The planned hours are displayed'], ['Select Labor cost', 'The total equals the hours multiplied by the rates']],
  },
];
// These IDs must not look like the IDs of the app (TC-101): a test case with the same ID would be updated.
const REPORTS = [
  { id: 'RPT-01', scenario: 'A manager exports the weekly sales report', priority: 'P1', module: 'Reports', steps: [['Open the weekly sales report', 'The sales of the last seven days are displayed'], ['Select Export and choose Excel', 'An Excel file with the same figures is downloaded']] },
  { id: 'RPT-02', scenario: 'A scheduled report arrives by email', priority: 'P2', module: 'Reports', steps: [['Schedule the report for every Monday at 08:00', 'The report is listed as scheduled'], ['Check the inbox on Monday after 08:00', 'The email has the report attached']] },
  { id: 'DSH-01', scenario: 'An alert appears when sales drop', priority: 'P0', module: 'Store Dashboard', steps: [['Set the alert to sales below 80% of the forecast', 'The alert is saved'], ['Record sales of 70% of the forecast', 'The dashboard shows the alert at the top']] },
];
const EMPLOYEES = [
  {
    name: 'Add a new employee', importance: 'Critical', description: 'Checks that a new employee can be added.', preconditions: 'A manager is signed in', testData: 'Sam Lee, sam.lee@example.com', status: 'Not Executed',
    steps: [['Open Employee Management and select Add', 'An empty form is displayed'], ['Enter the name and email, and save', 'Sam Lee is in the list of employees']],
  },
  {
    name: 'Refuse an email that is already used', importance: 'High', description: 'Checks that two employees cannot share an email.', preconditions: 'An employee with the email exists', testData: 'sam.lee@example.com', status: 'Blocked',
    steps: [['Add an employee with the same email', 'The form accepts the input'], ['Save', 'A message says that the email is already used']],
  },
  {
    name: 'Upload a document that is too large', importance: 'Low', description: 'Checks the size limit for documents.', preconditions: 'The profile of an employee is open', testData: 'A PDF of 30 MB', status: 'Not Executed',
    steps: [['Select Documents and choose the file', 'The size of the file is checked'], ['Wait for the result', 'A message names the limit, and nothing is saved']],
  },
];

const numbered = (texts) => texts.map((t, i) => `${i + 1}. ${t}`).join('\n');
/** columns: [[field, heading]]. rows: what the file contains, by heading. perStep: a row for each step, instead of numbered steps in one cell. */
function layout(value, label, columns, samples, perStep = false) {
  const cases = samples.map((c) => ({ ...c, steps: c.steps.map(([action, expected]) => ({ action, expected })) }));
  const toRow = (values) => Object.fromEntries(columns.map(([id, heading]) => [heading, values[id] || '']));
  const rows = perStep
    ? cases.flatMap((c) => c.steps.map((s, i) => toRow(i ? s : { ...c, ...s })))
    : cases.map((c) => toRow({ ...c, action: numbered(c.steps.map((s) => s.action)), expected: numbered(c.steps.map((s) => s.expected)) }));
  return { value, label, columns: columns.map(([, heading]) => heading), cases, rows, perStep };
}
const STANDARD = ['id', 'name', 'module', 'subModule', 'scenario', 'importance', 'priority', 'description', 'preconditions', 'testData', 'action', 'expected', 'actual', 'status', 'assignedTo', 'environment', 'comments'];
/** value is also the end of the file name. */
export const SAMPLE_LAYOUTS = [
  layout('standard', 'Standard, all columns', STANDARD.map((id) => [id, FIELD[id].label]), SIGN_IN),
  layout('export', 'Same as the test case export', [['name', 'Summary'], ['preconditions', 'Precondition'], ['action', 'Step'], ['testData', 'Test Data'], ['expected', 'Expected Result']], SCHEDULING, true),
  layout('name-steps-status', 'Name, steps and status', [['name', 'Test Case Name'], ['preconditions', 'Preconditions'], ['action', 'Actions'], ['expected', 'Expected Result'], ['status', 'Status']], LABOR),
  layout('id-scenario-module', 'ID, scenario and module', [['id', 'Test Case ID'], ['scenario', 'Scenario'], ['action', 'Test Steps'], ['expected', 'Expected Result'], ['priority', 'Priority'], ['module', 'Module']], REPORTS),
  layout('name-importance-data', 'Name, importance and test data', [['name', 'Name'], ['importance', 'Importance'], ['description', 'Description'], ['preconditions', 'Preconditions'], ['testData', 'Test Data'], ['action', 'Actions'], ['expected', 'Expected Result'], ['status', 'Status']], EMPLOYEES),
];
export const SAMPLE_FORMATS = [['xlsx', 'Excel'], ['csv', 'CSV'], ['json', 'JSON'], ['docx', 'Word']];

/** A minimal Word document with one table. */
async function wordBlob({ columns, rows }) {
  const { default: JSZip } = await import('jszip');
  const escape = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const cell = (text, bold) => `<w:tc><w:tcPr><w:tcW w:w="${Math.floor(14400 / columns.length)}" w:type="dxa"/></w:tcPr>${text.split('\n').map((l) => `<w:p><w:r>${bold ? '<w:rPr><w:b/></w:rPr>' : ''}<w:t xml:space="preserve">${escape(l)}</w:t></w:r></w:p>`).join('')}</w:tc>`;
  const border = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map((s) => `<w:${s} w:val="single" w:sz="4" w:space="0" w:color="999999"/>`).join('');
  const table = `<w:tbl><w:tblPr><w:tblW w:w="0" w:type="auto"/><w:tblBorders>${border}</w:tblBorders></w:tblPr><w:tblGrid>${columns.map(() => '<w:gridCol/>').join('')}</w:tblGrid><w:tr>${columns.map((c) => cell(c, true)).join('')}</w:tr>${rows.map((row) => `<w:tr>${columns.map((c) => cell(row[c])).join('')}</w:tr>`).join('')}</w:tbl>`;
  const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const zip = new JSZip();
  zip.file('[Content_Types].xml', `${xml}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`);
  zip.file('_rels/.rels', `${xml}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`);
  zip.file('word/document.xml', `${xml}<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${table}<w:p/><w:sectPr><w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/><w:pgMar w:top="1000" w:right="1000" w:bottom="1000" w:left="1000" w:header="700" w:footer="700" w:gutter="0"/></w:sectPr></w:body></w:document>`);
  return zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
}

export async function downloadSample(layoutId, format) {
  const chosen = SAMPLE_LAYOUTS.find((l) => l.value === layoutId);
  const filename = `test-cases-sample-${layoutId}`;
  if (format === 'json') { downloadBlob(new Blob([JSON.stringify(chosen.rows, null, 2)], { type: 'application/json' }), `${filename}.json`); return; }
  if (format === 'docx') { downloadBlob(await wordBlob(chosen), `${filename}.docx`); return; }
  if (layoutId === 'export') { await exportCases(chosen.cases, { format, filename }); return; }
  await exportTable({ format, filename, title: 'Test cases', columns: chosen.columns.map((c) => ({ key: c, label: c })), rows: chosen.rows });
}
