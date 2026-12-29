import { RESULT_STATUSES, RUN_STATUSES } from '../utils/constants';
import { enhancementState } from '../utils/enhancements';
import { dayKey, formatDate, percent } from '../utils/format';
import { isOpenDefect, summarize } from '../utils/metrics';
import { LEFT, MUTED, startPdf, WIDTH } from './pdf';

// The light theme's status colors. A PDF cannot use the CSS variables.
const COLORS = { Pass: [12, 143, 106], Fail: [216, 58, 65], Blocked: [232, 162, 0], Skipped: [90, 100, 120], 'In Progress': [47, 86, 217], Retest: [139, 70, 214], 'Not Executed': [197, 204, 218] };

/** Everything the report says, without any layout. */
export function buildEnhancementReport({ name, cases, runs, defects, userName, projectName }) {
  const stats = summarize(cases);
  const ids = new Set(cases.map((c) => c.id));
  const latest = new Map(); // case ID → its latest run with a result
  runs.filter((r) => ids.has(r.caseId) && r.executedAt).forEach((r) => {
    if (!latest.has(r.caseId) || r.executedAt > latest.get(r.caseId).executedAt) latest.set(r.caseId, r);
  });
  const row = (c) => {
    const run = latest.get(c.id);
    const result = run?.history.filter((h) => RESULT_STATUSES.includes(h.status)).at(-1);
    const shown = result?.status === c.status ? result : null; // a test that waits again has no current result
    return { id: c.id, name: c.name, status: c.status, tester: shown ? userName(shown.by) : '', date: shown ? formatDate(shown.at) : '', reason: shown?.comment || shown?.stepResults.filter((s) => s.actual).map((s) => s.actual).join('; ') || '' };
  };
  const rows = cases.map(row);
  return {
    name, stats, rows, state: enhancementState(stats),
    projects: [...new Set(cases.map((c) => projectName(c.projectId)))].join(', '),
    problems: rows.filter((r) => r.status === 'Fail' || r.status === 'Blocked'),
    defects: defects.filter((d) => ids.has(d.caseId) && isOpenDefect(d)).map((d) => ({ id: d.id, title: d.title, caseId: d.caseId, severity: d.severity, status: d.status, assignee: userName(d.assignedTo) })),
  };
}

/** The report as a PDF, with room for signatures. */
export async function exportEnhancementReport(input) {
  const report = buildEnhancementReport(input);
  const { stats } = report;
  const pdf = await startPdf(report.name, `Enhancement test report. ${report.projects}. ${formatDate(dayKey())}.`);
  const { doc } = pdf;
  pdf.figures([[report.state, 'State'], [`${stats.executed} of ${stats.total}`, 'Executed'], [stats.passRate == null ? 'No results' : percent(stats.passRate), 'Passed, of executed'], [String(report.defects.length), 'Open defects']]);

  let x = LEFT;
  const used = RUN_STATUSES.filter((s) => stats.counts[s]);
  used.forEach((s) => { const w = (stats.counts[s] / stats.total) * WIDTH; doc.setFillColor(...COLORS[s]); doc.rect(x, pdf.y, w, 4, 'F'); x += w; });
  pdf.y += 9;
  x = LEFT;
  used.forEach((s) => {
    const label = `${s} ${stats.counts[s]}`;
    doc.setFillColor(...COLORS[s]); doc.rect(x, pdf.y - 2.4, 2.6, 2.6, 'F');
    pdf.text(label, 8.5, { x: x + 4 });
    x += doc.getTextWidth(label) + 10;
  });
  pdf.y += 11;

  pdf.table('Failed and blocked tests', [{ key: 'id', label: 'ID', width: 17 }, { key: 'name', label: 'Test case', width: 62 }, { key: 'status', label: 'Status', width: 17 }, { key: 'reason', label: 'What happened' }], report.problems, 'None.');
  pdf.table('Open defects', [{ key: 'id', label: 'ID', width: 19 }, { key: 'title', label: 'Title' }, { key: 'caseId', label: 'Test case', width: 20 }, { key: 'severity', label: 'Severity', width: 18 }, { key: 'status', label: 'Status', width: 22 }, { key: 'assignee', label: 'Assigned to', width: 30 }], report.defects, 'None.');
  pdf.table('All test cases', [{ key: 'id', label: 'ID', width: 17 }, { key: 'name', label: 'Test case' }, { key: 'status', label: 'Status', width: 25 }, { key: 'tester', label: 'Tested by', width: 32 }, { key: 'date', label: 'Date', width: 24 }], report.rows, 'None.');

  pdf.room(36);
  pdf.text('Sign-off', 12, { bold: true });
  pdf.y += 18;
  doc.setDrawColor(...MUTED);
  ['Name', 'Signature', 'Date'].forEach((label, i) => {
    const start = LEFT + i * 63;
    doc.line(start, pdf.y, start + 56, pdf.y);
    pdf.y += 4.5; pdf.text(label, 8, { color: MUTED, x: start }); pdf.y -= 4.5;
  });
  pdf.finish(`${report.name} - report`);
}
