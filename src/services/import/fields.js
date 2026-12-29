import { CASE_STATUSES, IMPORTANCE, PRIORITIES, TEST_TYPES } from '../../utils/constants';

/** Lower case letters and digits only, in any alphabet, so "Test-Case Name" equals "testcasename". */
export const plain = (text) => String(text ?? '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

/**
 * The app's standard format. Every uploaded column is matched to one of these.
 * names: other headings that mean the same. long: free text, so several columns can be joined.
 */
export const IMPORT_FIELDS = [
  { id: 'id', label: 'Test Case ID', names: ['ID', 'TC ID', 'TCID', 'Case ID', 'Test ID', 'Test Case No', 'Test Case Number', 'TC No', 'Test Case Key', 'Key', 'Reference', 'Ref'] },
  { id: 'name', label: 'Test Case Name', names: ['Name', 'Title', 'Test Case Title', 'Test Name', 'Test Title', 'Case Name', 'Case Title', 'Summary', 'Test Summary', 'Test Case Summary', 'TC Name', 'TC Title', 'Test Case'] },
  { id: 'module', label: 'Module', names: ['Module Name', 'Feature', 'Feature Name', 'Component', 'Functionality', 'Functional Area', 'Area', 'Epic', 'Section'] },
  { id: 'subModule', label: 'Sub Module', names: ['Submodule Name', 'Sub Feature', 'Sub Component', 'Sub Section', 'Sub Area', 'Screen', 'Page', 'Screen Name'] },
  { id: 'scenario', label: 'Test Scenario', long: true, names: ['Scenario', 'Scenario Name', 'Test Scenario Name', 'Scenario Description', 'Use Case', 'User Story', 'Requirement', 'Test Condition'] },
  { id: 'importance', label: 'Importance', names: ['Severity', 'Criticality', 'Importance Level', 'Business Impact', 'Risk'], values: IMPORTANCE },
  { id: 'priority', label: 'Priority', names: ['Test Priority', 'Priority Level', 'Prio', 'Case Priority'], values: PRIORITIES },
  { id: 'description', label: 'Description', long: true, names: ['Test Description', 'Test Case Description', 'Desc', 'Details', 'Objective', 'Test Objective', 'Purpose', 'Case Description'] },
  { id: 'preconditions', label: 'Preconditions', long: true, names: ['Pre Condition', 'Precondition', 'Prerequisite', 'Prerequisites', 'Pre Requisites', 'Setup', 'Given', 'Assumptions'] },
  { id: 'testData', label: 'Test Data', long: true, names: ['Data', 'Input', 'Input Data', 'Test Input', 'Inputs', 'Sample Data', 'Test Values'] },
  { id: 'action', label: 'Actions', long: true, names: ['Action', 'Test Steps', 'Test Step', 'Steps', 'Step', 'Steps to Execute', 'Steps to Reproduce', 'Step Description', 'Execution Steps', 'Test Procedure', 'Procedure', 'Test Action', 'Test Actions', 'Step Action', 'Step Details', 'When', 'Instructions'] },
  { id: 'expected', label: 'Expected Result', long: true, names: ['Expected Results', 'Expected', 'Expected Outcome', 'Expected Output', 'Expected Behavior', 'Expected Behaviour', 'ER', 'Then', 'Acceptance Criteria', 'Step Expected', 'Step Expected Result'] },
  { id: 'actual', label: 'Actual Result', long: true, names: ['Actual Results', 'Actual', 'Actual Outcome', 'Actual Output', 'Actual Behavior', 'Actual Behaviour', 'AR', 'Observed Result', 'Observation'] },
  { id: 'status', label: 'Status', names: ['Test Status', 'Result', 'Test Result', 'Execution Status', 'Pass/Fail', 'Pass or Fail', 'Outcome', 'Execution Result', 'Test Case Status'], values: CASE_STATUSES },
  { id: 'assignedTo', label: 'Assigned To', names: ['Assignee', 'Owner', 'Tester', 'Tested By', 'Executed By', 'Assigned Tester', 'QA', 'QA Owner', 'Responsible'] },
  { id: 'environment', label: 'Environment', names: ['Env', 'Test Environment', 'Browser', 'Platform', 'Test Env'] },
  { id: 'comments', label: 'Comments', long: true, names: ['Comment', 'Remarks', 'Remark', 'Notes', 'Note', 'Additional Comments', 'QA Comments'] },
  // Not in the 17 standard columns, but the app's own exports contain them.
  { id: 'suite', label: 'Test Suite', names: ['Suite', 'Suite Name', 'Test Suite Name', 'Folder'] },
  { id: 'enhancement', label: 'Enhancement', names: ['Enhancement Name', 'Enhancement Title', 'Change Request', 'Release Item'] },
  { id: 'type', label: 'Test Type', names: ['Type', 'Testing Type', 'Test Case Type', 'Category', 'Test Category'], values: TEST_TYPES },
  { id: 'stepNo', label: 'Step No', names: ['Step Number', 'Step ID', 'Steps No', 'Action No', 'Action Number'] },
];
export const FIELD = Object.fromEntries(IMPORT_FIELDS.map((f) => [f.id, f]));

/** Columns that are recognized but have nothing to import. */
const NOT_NEEDED = new Set(['Created By', 'Created Date', 'Created On', 'Created At', 'Updated Date', 'Updated On', 'Updated At', 'Last Updated', 'Modified Date', 'S No', 'Sr No', 'Sl No', 'Serial No', 'Serial Number', 'Sno', 'No'].map(plain));

/** plain heading → field id */
export const HEADINGS = new Map(IMPORT_FIELDS.flatMap((f) => [f.label, ...f.names].map((n) => [plain(n), f.id])));
export const isNotNeeded = (heading) => NOT_NEEDED.has(plain(heading)) || heading.trim() === '#';

/* ---------- Values ---------- */

const synonyms = (map) => new Map(Object.entries(map).flatMap(([value, words]) => [value, ...words].map((w) => [plain(w), value])));
const VALUES = {
  status: synonyms({
    Pass: ['Passed', 'OK', 'Success', 'Successful', 'P', 'Done and passed'], Fail: ['Failed', 'Failure', 'Not OK', 'F', 'Error'], Blocked: ['Block', 'On Hold', 'Blocker'],
    Skipped: ['Skip', 'Not Applicable'], 'In Progress': ['Running', 'Ongoing', 'WIP', 'Started'], Retest: ['Re Test', 'Ready for Retest', 'To Retest'],
    'Not Executed': ['Not Run', 'Unexecuted', 'Untested', 'Not Tested', 'Pending', 'To Do', 'Not Started', 'No Run', 'New', 'NA', 'Yet to Execute', 'Open'],
  }),
  importance: synonyms({ Critical: ['Blocker', 'Highest', 'Very High', 'Urgent'], High: ['Major', 'Important'], Medium: ['Normal', 'Moderate', 'Average', 'Med'], Low: ['Minor', 'Trivial', 'Lowest', 'Very Low'] }),
  priority: synonyms({ P0: ['Critical', 'Highest', 'Urgent', 'Blocker', 'Immediate', 'Very High', '0'], P1: ['High', 'Major', '1', 'Priority 1'], P2: ['Medium', 'Normal', 'Moderate', 'Med', '2', 'Priority 2'], P3: ['Low', 'Lowest', 'Minor', 'Trivial', 'Very Low', '3', 'Priority 3'] }),
  type: synonyms({ Functional: ['Function', 'Manual', 'Positive', 'Negative'], UI: ['GUI', 'User Interface', 'Visual', 'UI/UX'], API: ['Web Service', 'Backend'], Integration: ['System Integration', 'SIT'], Regression: ['Retest'], Smoke: ['Sanity'] }),
};

/** "passed" → "Pass". Returns undefined for a word the app does not know. */
export const knownValue = (field, text) => VALUES[field].get(plain(text));
