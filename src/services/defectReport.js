import { DEFECT_STATUSES, IMPORTANCE } from '../utils/constants';
import { ageInDays, isOverdue, periodStats } from '../utils/defects';
import { dayKey, formatDate, lastDays, percent, plural } from '../utils/format';
import { groupBy, isOpenDefect } from '../utils/metrics';
import { startPdf } from './pdf';

/** A PDF about the given defects: totals, severity by status, modules, and every open defect. */
export async function exportDefectReport({ defects, scopeName, filtered, userName }) {
  const open = defects.filter(isOpenDefect);
  const stats = periodStats(defects, lastDays(30));
  const pdf = await startPdf('Defect report', `${scopeName}. ${plural(defects.length, 'defect')}${filtered ? ' matching the filters' : ''}. ${formatDate(dayKey())}.`);
  pdf.figures([[String(open.length), 'Open'], [String(open.filter((d) => d.severity === 'Critical').length), 'Critical and open'], [String(open.filter(isOverdue).length), 'Overdue'], [String(stats.closed), 'Closed, last 30 days']]);
  pdf.y += 8;
  const used = DEFECT_STATUSES.filter((s) => defects.some((d) => d.status === s));
  pdf.table('Severity and status', [{ key: 'severity', label: 'Severity' }, ...used.map((s) => ({ key: s, label: s })), { key: 'total', label: 'Total' }],
    IMPORTANCE.map((severity) => { const list = defects.filter((d) => d.severity === severity); return { severity, total: list.length, ...Object.fromEntries(used.map((s) => [s, list.filter((d) => d.status === s).length])) }; }), 'None.');
  pdf.table('Modules', [{ key: 'module', label: 'Module' }, { key: 'total', label: 'Defects', width: 28 }, { key: 'open', label: 'Open', width: 28 }, { key: 'critical', label: 'Critical and open', width: 34 }],
    [...groupBy(defects, (d) => d.module)].map(([module, list]) => ({ module, total: list.length, open: list.filter(isOpenDefect).length, critical: list.filter((d) => isOpenDefect(d) && d.severity === 'Critical').length })).sort((a, b) => b.open - a.open || b.total - a.total), 'None.');
  pdf.table('Quality of fixes, last 30 days', [{ key: 'label', label: 'Measure' }, { key: 'value', label: 'Value', width: 50 }], [
    { label: 'Average time from report to close', value: stats.averageDays == null ? 'Nothing closed' : plural(Math.round(stats.averageDays * 10) / 10, 'day') },
    { label: 'Fixes that were reopened', value: stats.reopenRate == null ? 'Nothing fixed' : `${stats.reopened} of ${stats.fixed} (${percent(stats.reopenRate)})` },
  ], 'None.');
  pdf.table('Open defects', [{ key: 'id', label: 'ID', width: 18 }, { key: 'title', label: 'Title' }, { key: 'severity', label: 'Severity', width: 17 }, { key: 'priority', label: 'Priority', width: 15 }, { key: 'status', label: 'Status', width: 21 }, { key: 'assignee', label: 'Assigned to', width: 28 }, { key: 'due', label: 'Due', width: 21 }, { key: 'age', label: 'Age', width: 15 }],
    [...open].sort((a, b) => IMPORTANCE.indexOf(a.severity) - IMPORTANCE.indexOf(b.severity) || a.priority.localeCompare(b.priority)).map((d) => ({ ...d, assignee: userName(d.assignedTo), due: d.dueDate ? formatDate(d.dueDate) : '', age: plural(ageInDays(d), 'day') })), 'None.');
  pdf.finish(`defect-report-${dayKey()}`);
}
