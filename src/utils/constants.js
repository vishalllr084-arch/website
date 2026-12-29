export const RUN_STATUSES = ['Pass', 'Fail', 'Blocked', 'Skipped', 'In Progress', 'Retest', 'Not Executed'];
export const CASE_STATUSES = RUN_STATUSES;
export const RESULT_STATUSES = ['Pass', 'Fail', 'Blocked']; // statuses that count as "executed"
export const DONE_STATUSES = [...RESULT_STATUSES, 'Skipped']; // nothing left to do; the others wait to be run
export const MAIN_STATUSES = [...RESULT_STATUSES, 'Not Executed']; // always shown in totals; the others only when used

export const IMPORTANCE = ['Critical', 'High', 'Medium', 'Low'];
export const PRIORITIES = ['P0', 'P1', 'P2', 'P3'];
export const TEST_TYPES = ['Functional', 'UI', 'API', 'Integration', 'Regression', 'Smoke'];

/** How far a test case is on its way to an automated test. Empty means nobody has decided yet. */
export const AUTOMATION_STATES = ['To automate', 'Automated', 'Manual only'];

export const PROJECT_STATUSES = ['Active', 'On Hold', 'Completed', 'Archived'];
export const CYCLE_STATUSES = ['Planned', 'In Progress', 'Completed'];

export const DEFECT_STATUSES = ['New', 'Open', 'In Progress', 'Fixed', 'Retest', 'Reopened', 'Closed', 'Rejected'];
export const DEFECT_DONE = ['Closed', 'Rejected'];
// Which status a defect may move to next.
export const DEFECT_FLOW = {
  New: ['Open', 'Rejected'],
  Open: ['In Progress', 'Rejected'],
  'In Progress': ['Fixed', 'Open'],
  Fixed: ['Retest', 'Reopened'],
  Retest: ['Closed', 'Reopened'],
  Reopened: ['In Progress', 'Rejected'],
  Closed: ['Reopened'],
  Rejected: ['Reopened'],
};

export const DEFECT_TYPES = ['Functional', 'UI', 'Performance', 'Security', 'Data', 'Integration'];
export const ROOT_CAUSES = ['Code error', 'Unclear requirement', 'Design gap', 'Configuration', 'Test data', 'Third party'];
export const REJECT_REASONS = ['Duplicate', 'Cannot reproduce', 'Works as designed', 'Will not be fixed'];

export const ROLES = ['Admin', 'QA Manager', 'QA Lead', 'QA Engineer', 'Viewer'];
export const ALL_PROJECT_ROLES = ['Admin', 'QA Manager']; // built-in roles that see every project without being a member

/** group is the heading a permission is listed under. */
export const PERMISSIONS = [
  { id: 'projects.manage', group: 'Planning', label: 'Create, edit and delete projects' },
  { id: 'suites.manage', group: 'Planning', label: 'Create, edit and delete test suites' },
  { id: 'cases.edit', group: 'Planning', label: 'Create, edit and import test cases' },
  { id: 'cases.delete', group: 'Planning', label: 'Delete test cases' },
  { id: 'library.manage', group: 'Planning', label: 'Manage templates and shared steps' },
  { id: 'execution.manage', group: 'Execution and defects', label: 'Create test cycles and assign testers' },
  { id: 'execution.run', group: 'Execution and defects', label: 'Execute tests and record results' },
  { id: 'defects.edit', group: 'Execution and defects', label: 'Create and edit defects' },
  { id: 'defects.delete', group: 'Execution and defects', label: 'Delete defects' },
  { id: 'comments.create', group: 'Collaboration and reporting', label: 'Post comments' },
  { id: 'reports.export', group: 'Collaboration and reporting', label: 'Export reports and data' },
  { id: 'users.manage', group: 'Administration', label: 'Add and edit users' },
  { id: 'settings.manage', group: 'Administration', label: 'Change modules, permissions and data' },
];

const all = PERMISSIONS.map((p) => p.id);
export const DEFAULT_ROLES = [
  { id: 'Admin', permissions: all },
  { id: 'QA Manager', permissions: all.filter((p) => p !== 'settings.manage') },
  { id: 'QA Lead', permissions: all.filter((p) => !['projects.manage', 'users.manage', 'settings.manage'].includes(p)) },
  { id: 'QA Engineer', permissions: ['cases.edit', 'execution.run', 'defects.edit', 'comments.create', 'reports.export'] },
  { id: 'Viewer', permissions: ['reports.export'] },
];

/** Starting points for roles that a team can add. */
export const ROLE_PRESETS = [
  { id: 'Manual Tester', permissions: ['cases.edit', 'execution.run', 'defects.edit', 'comments.create', 'reports.export'] },
  { id: 'Automation Tester', permissions: ['cases.edit', 'library.manage', 'execution.manage', 'execution.run', 'defects.edit', 'comments.create', 'reports.export'] },
  { id: 'Developer', permissions: ['defects.edit', 'comments.create', 'reports.export'] },
  { id: 'Project Manager', permissions: ['projects.manage', 'execution.manage', 'comments.create', 'reports.export'], allProjects: true },
];

export const COLLECTIONS = [
  'meta', 'roles', 'users', 'projects', 'suites', 'testCases', 'versions', 'cycles', 'runs',
  'defects', 'comments', 'sharedSteps', 'templates', 'notifications', 'activity', 'imports', 'importMappings',
];

// Prefix used for readable, automatically generated IDs.
export const ID_PREFIX = {
  users: 'U', projects: 'PRJ', suites: 'TS', testCases: 'TC', cycles: 'CY', runs: 'RUN',
  defects: 'BUG', sharedSteps: 'SS', templates: 'TPL', imports: 'IMP',
};

export const MAX_FILE_MB = 5;
