import { DEFECT_STATUSES, DONE_STATUSES, IMPORTANCE, MAIN_STATUSES, RESULT_STATUSES, RUN_STATUSES } from '../utils/constants';
import { automationStats } from '../utils/automation';
import { enhancementState, listEnhancements } from '../utils/enhancements';
import { ageInDays, isOverdue, latestResults, periodStats } from '../utils/defects';
import { attemptsOf, groupBy, isOpenDefect, resultsPerDay, summarize } from '../utils/metrics';
import { dayKey, formatDay } from '../utils/format';

const round = (v) => (v == null ? null : Math.round(v));
const statusColumn = (s) => ({ key: s, label: s, number: true });
const RESULT_COLUMNS = RESULT_STATUSES.map(statusColumn);
/** The less common statuses get a column only when a row has them. */
const statusColumns = (rows) => RUN_STATUSES.filter((s) => MAIN_STATUSES.includes(s) || rows.some((r) => r[s])).map(statusColumn);
const statusCells = ({ counts }) => Object.fromEntries(RUN_STATUSES.map((s) => [s, counts[s]]));
const PASS_RATE = { key: 'passRate', label: 'Pass %', number: true, percent: true };

/** The reports by subject, as they are listed on the page. */
export const REPORT_GROUPS = [
  { label: 'Execution', ids: ['execution', 'passfail', 'testers', 'pending'] },
  { label: 'Test cases', ids: ['project', 'module', 'enhancement', 'coverage', 'traceability', 'automation'] },
  { label: 'Defects', ids: ['defects', 'defect-modules', 'defect-workload', 'defect-age'] },
];

/**
 * scope: { projects, suites, cases, cycles, runs, defects }
 * ctx:   { userName(id), projectName(id), days: [YYYY-MM-DD, ...] }
 * Each report returns { columns, rows, chart }. The page and every export format use the same result.
 * Columns with exportOnly repeat what another column shows on the page, so only files have them.
 */
export const REPORTS = [
  {
    id: 'execution', name: 'Test execution summary', description: 'Progress and results of every test cycle.',
    build: ({ cycles, runs }, { projectName }) => {
      const byCycle = groupBy(runs, (r) => r.cycleId);
      const rows = cycles.map((c) => {
        const s = summarize(byCycle.get(c.id) || []);
        return { cycle: c.name, project: projectName(c.projectId), state: c.status, total: s.total, ...statusCells(s), progress: round(s.progress), passRate: round(s.passRate), label: `${c.name}, ${projectName(c.projectId)}` };
      });
      return {
        columns: [{ key: 'cycle', label: 'Cycle' }, { key: 'project', label: 'Project' }, { key: 'state', label: 'Status' }, { key: 'total', label: 'Tests', number: true }, ...statusColumns(rows), { key: 'progress', label: 'Executed %', number: true, percent: true }, PASS_RATE],
        rows, chart: { type: 'status', labelKey: 'label' },
      };
    },
  },
  {
    id: 'project', name: 'Project-wise report', description: 'Current status of all test cases, by project.',
    build: ({ projects, suites, cases, defects }) => {
      const rows = projects.map((p) => {
        const s = summarize(cases.filter((c) => c.projectId === p.id));
        return { project: p.name, suites: suites.filter((x) => x.projectId === p.id).length, total: s.total, ...statusCells(s), passRate: round(s.passRate), openDefects: defects.filter((d) => d.projectId === p.id && isOpenDefect(d)).length };
      });
      return {
        columns: [{ key: 'project', label: 'Project' }, { key: 'suites', label: 'Suites', number: true }, { key: 'total', label: 'Test cases', number: true }, ...statusColumns(rows), PASS_RATE, { key: 'openDefects', label: 'Open defects', number: true }],
        rows, chart: { type: 'status', labelKey: 'project' },
      };
    },
  },
  {
    id: 'module', name: 'Module-wise report', description: 'Current status of all test cases, by module.',
    build: ({ cases, defects }) => {
      const rows = [...groupBy(cases, (c) => c.module)].map(([module, list]) => {
        const s = summarize(list);
        return { module, total: s.total, ...statusCells(s), passRate: round(s.passRate), openDefects: defects.filter((d) => d.module === module && isOpenDefect(d)).length };
      }).sort((a, b) => b.total - a.total);
      return {
        columns: [{ key: 'module', label: 'Module' }, { key: 'total', label: 'Test cases', number: true }, ...statusColumns(rows), PASS_RATE, { key: 'openDefects', label: 'Open defects', number: true }],
        rows, chart: { type: 'status', labelKey: 'module' },
      };
    },
  },
  {
    id: 'enhancement', name: 'Enhancement-wise report', description: 'Current status of the test cases of each enhancement. For a report of one enhancement, use Export on its page.',
    build: ({ cases, defects }) => {
      const rows = listEnhancements(cases).map((e) => {
        const s = summarize(e.cases);
        const ids = new Set(e.cases.map((c) => c.id));
        return { enhancement: e.name, state: enhancementState(s), total: s.total, ...statusCells(s), progress: round(s.progress), passRate: round(s.passRate), openDefects: defects.filter((d) => ids.has(d.caseId) && isOpenDefect(d)).length };
      });
      return {
        columns: [{ key: 'enhancement', label: 'Enhancement' }, { key: 'state', label: 'State' }, { key: 'total', label: 'Test cases', number: true }, ...statusColumns(rows), { key: 'progress', label: 'Executed %', number: true, percent: true }, PASS_RATE, { key: 'openDefects', label: 'Open defects', number: true }],
        rows, chart: { type: 'status', labelKey: 'enhancement' },
      };
    },
  },
  {
    id: 'passfail', name: 'Pass/fail report', description: 'Results recorded per day. A test that ran twice counts twice.', usesRange: true,
    build: ({ runs }, { days }) => {
      const rows = resultsPerDay(attemptsOf(runs), days).map((r) => {
        const executed = r.Pass + r.Fail + r.Blocked;
        return { ...r, executed, passRate: executed ? round((r.Pass / executed) * 100) : null };
      });
      return {
        columns: [{ key: 'day', label: 'Date' }, { key: 'executed', label: 'Executed', number: true }, ...RESULT_COLUMNS, PASS_RATE],
        rows, chart: { type: 'trend' },
      };
    },
  },
  {
    id: 'defects', name: 'Defect summary', description: 'Defects reported in the period, by severity and status.', usesRange: true,
    build: ({ defects }, { days }) => {
      const inRange = defects.filter((d) => dayKey(d.createdAt) >= days[0]);
      return {
        columns: [{ key: 'severity', label: 'Severity' }, { key: 'total', label: 'Total', number: true }, ...DEFECT_STATUSES.map((s) => ({ key: s, label: s, number: true }))],
        rows: IMPORTANCE.map((severity) => {
          const list = inRange.filter((d) => d.severity === severity);
          return { severity, total: list.length, ...Object.fromEntries(DEFECT_STATUSES.map((s) => [s, list.filter((d) => d.status === s).length])) };
        }),
        chart: { type: 'bar', labelKey: 'severity', valueKey: 'total', valueLabel: 'Defects reported' },
      };
    },
  },
  {
    id: 'defect-modules', name: 'Defects by module', description: 'All defects of each module, what is still open, and how fixes held up in the period.', usesRange: true,
    build: ({ defects }, { days }) => {
      const rows = [...groupBy(defects, (d) => d.module)].map(([module, list]) => {
        const open = list.filter(isOpenDefect);
        const s = periodStats(list, days);
        return { module, total: list.length, open: open.length, critical: open.filter((d) => d.severity === 'Critical').length, overdue: open.filter(isOverdue).length, reported: s.reported, closed: s.closed, averageDays: s.averageDays == null ? null : Math.round(s.averageDays * 10) / 10, reopenRate: round(s.reopenRate) };
      }).sort((a, b) => b.open - a.open || b.total - a.total);
      return {
        columns: [{ key: 'module', label: 'Module' }, { key: 'total', label: 'Total', number: true }, { key: 'open', label: 'Open', number: true }, { key: 'critical', label: 'Critical and open', number: true }, { key: 'overdue', label: 'Overdue', number: true }, { key: 'reported', label: 'Reported in period', number: true }, { key: 'closed', label: 'Closed in period', number: true }, { key: 'averageDays', label: 'Average days to close', number: true }, { key: 'reopenRate', label: 'Fixes reopened %', number: true, percent: true }],
        rows, chart: { type: 'bar', labelKey: 'module', valueKey: 'open', valueLabel: 'Open defects' },
      };
    },
  },
  {
    id: 'defect-workload', name: 'Defect workload', description: 'Open defects per assignee now, and what was closed in the period.', usesRange: true,
    build: ({ defects }, { userName, days }) => {
      const rows = [...groupBy(defects, (d) => d.assignedTo || '')].map(([id, list]) => {
        const open = list.filter(isOpenDefect);
        const count = (...statuses) => open.filter((d) => statuses.includes(d.status)).length;
        return { assignee: userName(id), open: open.length, critical: open.filter((d) => d.severity === 'Critical').length, overdue: open.filter(isOverdue).length, todo: count('New', 'Open', 'Reopened'), doing: count('In Progress'), retest: count('Fixed', 'Retest'), closed: periodStats(list, days).closed };
      }).sort((a, b) => b.open - a.open);
      return {
        columns: [{ key: 'assignee', label: 'Assigned to' }, { key: 'open', label: 'Open', number: true }, { key: 'critical', label: 'Critical and open', number: true }, { key: 'overdue', label: 'Overdue', number: true }, { key: 'todo', label: 'To start', number: true }, { key: 'doing', label: 'In progress', number: true }, { key: 'retest', label: 'To retest', number: true }, { key: 'closed', label: 'Closed in period', number: true }],
        rows, chart: { type: 'bar', labelKey: 'assignee', valueKey: 'open', valueLabel: 'Open defects' },
      };
    },
  },
  {
    id: 'defect-age', name: 'Open defects by age', description: 'Every open defect, the oldest first.',
    build: ({ defects }, { userName, projectName }) => {
      const rows = defects.filter(isOpenDefect).map((d) => ({ id: d.id, name: d.title, project: projectName(d.projectId), module: d.module, severity: d.severity, priority: d.priority, state: d.status, assignee: userName(d.assignedTo), due: d.dueDate || null, late: isOverdue(d) ? 'Yes' : 'No', age: ageInDays(d) })).sort((a, b) => b.age - a.age);
      return {
        columns: [{ key: 'id', label: 'ID' }, { key: 'name', label: 'Defect' }, { key: 'project', label: 'Project' }, { key: 'module', label: 'Module' }, { key: 'severity', label: 'Severity' }, { key: 'priority', label: 'Priority' }, { key: 'state', label: 'Status' }, { key: 'assignee', label: 'Assigned to' }, { key: 'due', label: 'Due date', date: true }, { key: 'late', label: 'Overdue', exportOnly: true }, { key: 'age', label: 'Age in days', number: true }],
        rows, chart: { type: 'bar', labelKey: 'severity', valueKey: 'count', valueLabel: 'Open defects', data: IMPORTANCE.map((severity) => ({ severity, count: rows.filter((r) => r.severity === severity).length })) },
      };
    },
  },
  {
    id: 'testers', name: 'Tester performance', description: 'Results each tester recorded in the period.', usesRange: true,
    build: ({ runs, defects }, { userName, days }) => {
      const attempts = attemptsOf(runs).filter((a) => dayKey(a.at) >= days[0]);
      const people = new Set([...runs.map((r) => r.assignedTo), ...attempts.map((a) => a.by)].filter(Boolean));
      return {
        columns: [{ key: 'tester', label: 'Tester' }, { key: 'executed', label: 'Executed', number: true }, ...RESULT_COLUMNS, PASS_RATE, { key: 'reported', label: 'Defects reported', number: true }, { key: 'waiting', label: 'Still to run (now)', number: true }],
        rows: [...people].map((id) => {
          const mine = attempts.filter((a) => a.by === id);
          const s = summarize(mine);
          return {
            tester: userName(id), executed: mine.length, Pass: s.counts.Pass, Fail: s.counts.Fail, Blocked: s.counts.Blocked, passRate: round(s.passRate),
            reported: defects.filter((d) => d.reportedBy === id && dayKey(d.createdAt) >= days[0]).length,
            waiting: runs.filter((r) => r.assignedTo === id && !DONE_STATUSES.includes(r.status)).length,
          };
        }).sort((a, b) => b.executed - a.executed),
        chart: { type: 'bar', labelKey: 'tester', valueKey: 'executed', valueLabel: 'Tests executed' },
      };
    },
  },
  {
    id: 'coverage', name: 'Test coverage', description: 'Share of each module’s test cases that are in a cycle and have been executed.',
    build: ({ cases, runs }, { projectName }) => {
      const planned = new Set(runs.map((r) => r.caseId));
      const executed = new Set(attemptsOf(runs).map((a) => a.caseId));
      return {
        columns: [{ key: 'project', label: 'Project' }, { key: 'module', label: 'Module' }, { key: 'total', label: 'Test cases', number: true }, { key: 'planned', label: 'In a cycle', number: true }, { key: 'executed', label: 'Executed', number: true }, { key: 'coverage', label: 'Coverage %', number: true, percent: true }],
        rows: [...groupBy(cases, (c) => `${c.projectId}|${c.module}`).values()].map((list) => {
          const done = list.filter((c) => executed.has(c.id)).length;
          return { project: projectName(list[0].projectId), module: list[0].module, label: `${list[0].module}, ${projectName(list[0].projectId)}`, total: list.length, planned: list.filter((c) => planned.has(c.id)).length, executed: done, coverage: round((done / list.length) * 100) };
        }).sort((a, b) => a.coverage - b.coverage),
        chart: { type: 'bar', labelKey: 'label', valueKey: 'coverage', valueLabel: 'Coverage %', percent: true },
      };
    },
  },
  {
    id: 'traceability', name: 'Traceability', description: 'From each enhancement to its test cases, their last result and the defects found.',
    build: ({ cases, runs, defects }, { projectName }) => {
      const latest = latestResults(runs);
      const found = groupBy(defects.filter((d) => d.caseId), (d) => d.caseId);
      const rows = [...listEnhancements(cases), { name: 'No enhancement', cases: cases.filter((c) => !String(c.enhancement || '').trim()) }].flatMap((e) => e.cases.map((c) => {
        const list = found.get(c.id) || [];
        const result = latest.get(c.id);
        return { enhancement: e.name, id: c.id, name: c.name, project: projectName(c.projectId), module: c.module, status: c.status, ran: result ? dayKey(result.at) : null, defects: list.map((d) => `${d.id} (${d.status})`).join(', ') || null, open: list.filter(isOpenDefect).length };
      }));
      const tested = (list) => list.filter((r) => r.ran).length;
      return {
        columns: [{ key: 'enhancement', label: 'Enhancement' }, { key: 'id', label: 'ID' }, { key: 'name', label: 'Test case' }, { key: 'project', label: 'Project' }, { key: 'module', label: 'Module' }, { key: 'status', label: 'Status' }, { key: 'ran', label: 'Last run', date: true }, { key: 'defects', label: 'Defects', wrap: true }, { key: 'open', label: 'Open defects', number: true, exportOnly: true }],
        rows, chart: { type: 'bar', labelKey: 'enhancement', valueKey: 'share', valueLabel: 'Test cases with a result %', percent: true, data: [...groupBy(rows, (r) => r.enhancement)].map(([enhancement, list]) => ({ enhancement, share: round((tested(list) / list.length) * 100) })).sort((a, b) => a.share - b.share).slice(0, 15) },
      };
    },
  },
  {
    id: 'automation', name: 'Automation coverage', description: 'Share of each module’s test cases that a script runs. Manual only ones are not counted.',
    build: ({ cases }) => {
      const rows = [...groupBy(cases, (c) => c.module)].map(([module, list]) => { const s = automationStats(list); return { module, total: list.length, automated: s.automated, planned: s.planned, manual: s.manual, undecided: s.undecided, coverage: round(s.share) }; }).sort((a, b) => (b.coverage ?? -1) - (a.coverage ?? -1) || b.total - a.total);
      return {
        columns: [{ key: 'module', label: 'Module' }, { key: 'total', label: 'Test cases', number: true }, { key: 'automated', label: 'Automated', number: true }, { key: 'planned', label: 'To automate', number: true }, { key: 'manual', label: 'Manual only', number: true }, { key: 'undecided', label: 'Not decided', number: true }, { key: 'coverage', label: 'Automated %', number: true, percent: true }],
        rows, chart: { type: 'bar', labelKey: 'module', valueKey: 'coverage', valueLabel: 'Automated %', percent: true, data: rows.filter((r) => r.coverage != null) },
      };
    },
  },
  {
    id: 'pending', name: 'Pending test cases', description: 'Everything not executed, in progress or waiting for a retest.',
    build: ({ cases, cycles, runs }, { userName, projectName }) => {
      const caseById = new Map(cases.map((c) => [c.id, c]));
      const cycleById = new Map(cycles.map((c) => [c.id, c]));
      const queued = runs.filter((r) => !DONE_STATUSES.includes(r.status) && caseById.has(r.caseId) && cycleById.get(r.cycleId)?.status !== 'Completed');
      const inQueue = new Set(queued.map((r) => r.caseId));
      const row = (c, status, cycle, assignee) => ({ id: c.id, name: c.name, project: projectName(c.projectId), module: c.module, priority: c.priority, cycle, assignee: userName(assignee), status });
      const rows = [
        ...queued.map((r) => row(caseById.get(r.caseId), r.status, cycleById.get(r.cycleId)?.name, r.assignedTo)),
        ...cases.filter((c) => !DONE_STATUSES.includes(c.status) && !inQueue.has(c.id)).map((c) => row(c, c.status, 'Not in an open cycle', c.assignedTo)),
      ].sort((a, b) => a.priority.localeCompare(b.priority));
      return {
        columns: [{ key: 'id', label: 'ID' }, { key: 'name', label: 'Test case' }, { key: 'project', label: 'Project' }, { key: 'module', label: 'Module' }, { key: 'priority', label: 'Priority' }, { key: 'cycle', label: 'Cycle' }, { key: 'assignee', label: 'Assigned to' }, { key: 'status', label: 'Status' }],
        rows,
        chart: { type: 'bar', labelKey: 'priority', valueKey: 'count', valueLabel: 'Pending tests', data: ['P0', 'P1', 'P2', 'P3'].map((p) => ({ priority: p, count: rows.filter((r) => r.priority === p).length })) },
      };
    },
  },
];

export const rangeLabel = (days) => `${formatDay(days[0])} to ${formatDay(days.at(-1))}`;
