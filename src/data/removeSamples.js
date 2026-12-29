import { ID_PREFIX } from '../utils/constants.js';
import { FIRST_ADMIN, NO_SAMPLES } from './seed.js';

/**
 * Early versions of the app started with sample records. This removes them once from a browser
 * that still has them. It can be deleted when nobody uses such a browser any more.
 *
 * Sample records were numbered from 101 in this order. One that has been renamed since is
 * treated as real and kept.
 */
const SAMPLES = {
  users: [
    'Aarav Mehta',
    'Sofia Reyes',
    'Daniel Okafor',
    'Mei Lin',
    'Lucas Weber',
    'Fatima Noor',
    'Ravi Iyer',
    'Hannah Cole',
  ],
  projects: [
    'Clockwise Time Clock',
    'Rota Scheduling',
    'Store Insights',
    'Demand Forecast API',
  ],
  suites: [
    'Login core flows',
    'Employee Management core flows',
    'Scheduling regression',
    'Labor Management regression',
    'Store Dashboard core flows',
    'Reports core flows',
    'Forecast regression',
    'Settings regression',
  ],
  testCases: [
    'Sign in with a valid email and password',
    'Reject sign in with a wrong password',
    'Lock the account after five failed attempts',
    'Reset a forgotten password by email',
    'End the session after 30 minutes of inactivity',
    'Add a new employee with required fields only',
    'Prevent duplicate employee email addresses',
    'Deactivate an employee with upcoming shifts',
    'Upload a food handler certificate',
    'Create a shift by dragging on the grid',
    'Publish a schedule and notify the team',
    'Block overlapping shifts for one employee',
    'Approve a shift swap request',
    'Copy last week’s schedule',
    'Calculate overtime above 40 hours',
    'Warn about a missed meal break',
    'Show labor cost as a share of sales',
    'Round punches to the nearest quarter hour',
    'Show today’s net sales on the dashboard',
    'Refresh widgets every five minutes',
    'Switch between stores from the header',
    'Raise an alert when labor cost passes target',
    'Export the labor report to Excel',
    'Email a report every Monday',
    'Keep report filters after a refresh',
    'Generate a weekly sales forecast',
    'Override a forecast day by hand',
    'Return forecast values from the API',
    'Apply a holiday to the forecast',
    'Update store opening hours',
    'Restrict settings to store managers',
    'Turn off low-stock notifications',
  ],
  cycles: [
    'Release 4.1 regression',
    'Release 4.2 regression',
    'Release 4.1 regression',
    'Release 4.2 regression',
    'Release 4.1 regression',
    'Release 4.2 regression',
    'Release 4.2 regression',
  ],
  defects: [
    'Sign in: the value was off by one day',
    'Sign in: an unhandled error message appeared',
    'Password reset: the old value was still shown after saving',
    'Documents: an unhandled error message appeared',
    'Overtime: the value was off by one day',
    'Overtime: an unhandled error message appeared',
    'Overtime: the page kept loading and never finished',
    'Filters: an unhandled error message appeared',
    'Sales widgets: an unhandled error message appeared',
    'Filters: the value was off by one day',
  ],
  sharedSteps: [
    'Sign in as store manager',
    'Open an employee profile',
  ],
  templates: [
    'API endpoint check',
    'Form validation',
  ],
};
const SAMPLE_RUNS = 57;

const number = (id) => Number(id.split('-')[1]) - 101;
const isSample = (collection, r) => r.id === `${ID_PREFIX[collection]}-${number(r.id) + 101}` && SAMPLES[collection][number(r.id)] === (r.name || r.title);
const idsOf = (list) => new Set(list.map((r) => r.id));

export function removeSamples(data) {
  const out = { ...data };
  const own = (collection) => data[collection].filter((r) => !isSample(collection, r));
  ['suites', 'testCases', 'cycles', 'defects', 'sharedSteps', 'templates'].forEach((c) => { out[c] = own(c); });

  // The first admin stays, so someone can always get in.
  out.users = data.users.filter((u) => u.id === 'U-101' || !isSample('users', u) || !u.email.endsWith('@example.com'))
    .map((u) => (u.id === 'U-101' && isSample('users', u) ? { ...u, name: FIRST_ADMIN.name, email: u.email === 'aarav.mehta@example.com' ? FIRST_ADMIN.email : u.email } : u));
  if (!out.users.some((u) => u.role === 'Admin' && u.status === 'Active')) out.users = out.users.map((u) => (u.id === 'U-101' ? { ...u, role: 'Admin', status: 'Active' } : u));
  const users = idsOf(out.users);
  const person = (id) => (users.has(id) ? id : null);

  // A sample project stays only if it holds something a person added.
  const inUse = new Set(['suites', 'testCases', 'cycles', 'defects'].flatMap((c) => out[c].map((r) => r.projectId)));
  out.projects = data.projects.filter((p) => !isSample('projects', p) || inUse.has(p.id)).map((p) => {
    const leadId = person(p.leadId) || 'U-101';
    return { ...p, leadId, memberIds: [...new Set([leadId, ...p.memberIds.filter((m) => users.has(m))])] };
  });

  const suites = idsOf(out.suites);
  const cases = idsOf(out.testCases);
  const cycles = idsOf(out.cycles);
  out.suites = out.suites.map((s) => ({ ...s, ownerId: person(s.ownerId) }));
  out.testCases = out.testCases.map((c) => ({ ...c, assignedTo: person(c.assignedTo), suiteId: suites.has(c.suiteId) ? c.suiteId : null }));
  out.cycles = out.cycles.map((c) => ({ ...c, suiteIds: (c.suiteIds || []).filter((id) => suites.has(id)) }));
  out.runs = data.runs.filter((r) => number(r.id) >= SAMPLE_RUNS && cases.has(r.caseId) && cycles.has(r.cycleId)).map((r) => ({ ...r, assignedTo: person(r.assignedTo) }));
  const runs = idsOf(out.runs);
  out.defects = out.defects.map((d) => ({ ...d, assignedTo: person(d.assignedTo), caseId: cases.has(d.caseId) ? d.caseId : null, runId: runs.has(d.runId) ? d.runId : null }));
  out.versions = data.versions.filter((v) => cases.has(v.caseId));

  const gone = new Set(Object.keys(ID_PREFIX).flatMap((c) => { const kept = idsOf(out[c]); return data[c].filter((r) => !kept.has(r.id)).map((r) => r.id); }));
  Object.entries(SAMPLES).forEach(([c, list]) => { const kept = idsOf(out[c]); list.forEach((_, i) => { const id = `${ID_PREFIX[c]}-${i + 101}`; if (!kept.has(id)) gone.add(id); }); });
  const fromSample = (r) => r.id.startsWith('seed-');
  out.comments = data.comments.filter((c) => !fromSample(c) && !gone.has(c.entityId));
  out.activity = data.activity.filter((a) => !fromSample(a) && !gone.has(a.entityId));
  out.notifications = data.notifications.filter((n) => !fromSample(n) && users.has(n.userId) && !(n.link || '').split(/[/?]/).some((part) => gone.has(part)));
  out.meta = [...data.meta.filter((m) => m.id !== NO_SAMPLES.id), NO_SAMPLES]; // counters stay, so IDs are never reused
  return out;
}
