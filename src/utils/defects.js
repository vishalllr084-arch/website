import { DEFECT_DONE, IMPORTANCE } from './constants';
import { dayKey } from './format';
import { attemptsOf, groupBy, isOpenDefect } from './metrics';
import { similarTo } from './similar';

const DAY = 86400000;

export const isOverdue = (d) => !!d.dueDate && isOpenDefect(d) && d.dueDate < dayKey();
export const ageInDays = (d) => Math.floor((Date.now() - new Date(d.createdAt).getTime()) / DAY);
export const daysToClose = (d) => (new Date(d.closedAt).getTime() - new Date(d.createdAt).getTime()) / DAY;

/** The quick views at the top of the Defects page. */
export const DEFECT_VIEWS = {
  open: isOpenDefect,
  critical: (d) => isOpenDefect(d) && d.severity === 'Critical',
  mine: (d, me) => isOpenDefect(d) && d.assignedTo === me,
  unassigned: (d) => isOpenDefect(d) && !d.assignedTo,
  overdue: isOverdue,
  retest: (d) => ['Fixed', 'Retest'].includes(d.status),
};

export const DEFECT_FILTERS = ['q', 'view', 'status', 'severity', 'priority', 'assignee', 'module', 'type', 'reporter', 'environment', 'cycle', 'from', 'to'];

/** cycleOf(run ID) gives the test cycle a defect was found in. */
export function filterDefects(defects, f, { me, cycleOf }) {
  const words = f.q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const inView = DEFECT_VIEWS[f.view];
  return defects.filter((d) => {
    if (words.length) {
      const hay = `${d.id} ${d.title} ${d.module} ${d.caseId || ''} ${d.description || ''}`.toLowerCase();
      if (!words.every((w) => hay.includes(w))) return false;
    }
    return (!inView || inView(d, me)) && ['status', 'severity', 'priority', 'module', 'type', 'environment'].every((k) => !f[k] || d[k] === f[k])
      && (!f.assignee || (f.assignee === 'none' ? !d.assignedTo : d.assignedTo === f.assignee)) && (!f.reporter || d.reportedBy === f.reporter)
      && (!f.cycle || cycleOf(d.runId) === f.cycle)
      && (!f.from || dayKey(d.createdAt) >= f.from) && (!f.to || dayKey(d.createdAt) <= f.to);
  });
}

/** Map of test case ID to its newest recorded result. */
export function latestResults(runs) {
  const latest = new Map();
  attemptsOf(runs).forEach((a) => { if (!latest.has(a.caseId) || a.at > latest.get(a.caseId).at) latest.set(a.caseId, a); });
  return latest;
}

/** How the linked test went since the defect moved to Retest: its passed or failed result, or null. */
export function retestResult(defect, latest) {
  if (defect.status !== 'Retest') return null;
  const since = defect.history.findLast((h) => h.status === 'Retest')?.at;
  const result = latest.get(defect.caseId);
  return result && result.at > since && ['Pass', 'Fail'].includes(result.status) ? result : null;
}

/** Up to three defects whose title shares at least half of its words with this one. */
export const similarDefects = (title, defects) => similarTo(title, defects, (d) => d.title);

/* ---------- Analytics ---------- */

/** Defects that were open at the end of each day. */
export function openPerDay(defects, days) {
  const timelines = defects.map((d) => d.history.map((h) => ({ day: dayKey(h.at), open: !DEFECT_DONE.includes(h.status) })));
  return days.map((day) => ({ day, Open: timelines.filter((t) => t.findLast((h) => h.day <= day)?.open).length }));
}

export function periodStats(defects, days) {
  const inPeriod = (at) => !!at && dayKey(at) >= days[0];
  const closed = defects.filter((d) => d.status === 'Closed' && inPeriod(d.closedAt));
  // Of the defects that were called fixed, how many came back.
  const fixed = defects.filter((d) => d.history.some((h) => h.status === 'Fixed' && inPeriod(h.at)));
  const reopened = fixed.filter((d) => {
    const first = d.history.findIndex((h) => h.status === 'Fixed' && inPeriod(h.at));
    return d.history.slice(first).some((h) => h.status === 'Reopened');
  });
  return {
    reported: defects.filter((d) => inPeriod(d.createdAt)).length,
    closed: closed.length, fixed: fixed.length, reopened: reopened.length,
    averageDays: closed.length ? closed.reduce((sum, d) => sum + daysToClose(d), 0) / closed.length : null,
    reopenRate: fixed.length ? (reopened.length / fixed.length) * 100 : null,
  };
}

const AGES = [['Under 3 days', 3], ['3 to 7 days', 8], ['8 to 14 days', 15], ['15 to 30 days', 31], ['Over 30 days', Infinity]];
export const byAge = (open) => AGES.map(([label, below], i) => ({ label, count: open.filter((d) => ageInDays(d) < below && (i === 0 || ageInDays(d) >= AGES[i - 1][1])).length }));
export const bySeverity = (open) => IMPORTANCE.map((label) => ({ label, count: open.filter((d) => d.severity === label).length }));

/** The largest groups first. Everything after the first `max` is added up as Other. */
export function countBy(defects, getLabel, max = 8) {
  const rows = [...groupBy(defects, getLabel)].map(([label, list]) => ({ label, count: list.length })).sort((a, b) => b.count - a.count);
  if (rows.length <= max) return rows;
  return [...rows.slice(0, max - 1), { label: 'Other', count: rows.slice(max - 1).reduce((sum, r) => sum + r.count, 0) }];
}
