import { useMemo } from 'react';
import { BarChart3 } from 'lucide-react';
import { DataTable } from '../../components/common/DataTable';
import { ExportMenu } from '../../components/common/ExportMenu';
import { EmptyState } from '../../components/common/Feedback';
import { Select } from '../../components/common/Fields';
import { PageHeader } from '../../components/common/Page';
import { LEVEL_COLORS, StatusBadge, STATUS_STYLE, Tag } from '../../components/common/Status';
import { ResultsTrend, StatusBreakdown, ValueBars } from '../../components/reports/Charts';
import { useLookup, useScope, useUrlFilters } from '../../hooks/useApp';
import { exportTable } from '../../services/importExport';
import { REPORT_GROUPS, REPORTS, rangeLabel } from '../../services/reports';
import { dayKey, formatDate, lastDays } from '../../utils/format';

function ReportChart({ chart, rows }) {
  if (chart.type === 'trend') return <ResultsTrend rows={rows} height={300} />;
  if (chart.type === 'status') return <StatusBreakdown rows={rows} {...chart} />;
  return <ValueBars {...chart} rows={chart.data || rows} />;
}

export default function Reports() {
  const scope = useScope();
  const lookup = useLookup();
  const { filters, setFilter } = useUrlFilters(['report', 'days']);
  const report = REPORTS.find((r) => r.id === filters.report) || REPORTS[0];
  const range = filters.days || '30';
  const today = dayKey();
  const days = useMemo(() => lastDays(Number(range)), [range, today]); // eslint-disable-line react-hooks/exhaustive-deps -- today moves the window at midnight
  const { columns, rows, chart } = useMemo(() => report.build(scope, { ...lookup, days }), [report, scope, lookup, days]);
  const keyed = useMemo(() => rows.map((r, i) => ({ ...r, rowId: i })), [rows]);
  const scopeName = scope.projectId ? lookup.projectName(scope.projectId) : 'All projects';

  // On the page the project is written under the module, which leaves room for the other columns.
  const paired = columns.some((c) => c.key === 'project') && columns.some((c) => c.key === 'module');
  const shown = columns.filter((c) => !c.exportOnly && !(paired && c.key === 'project'));
  const cell = (c) => (r) => {
    const v = r[c.key];
    if (paired && c.key === 'module') return <>{v}{!scope.projectId && <span className="block text-muted">{r.project}</span>}</>;
    if (c.key === 'due' && v && r.late === 'Yes') return <span className="whitespace-nowrap">{formatDate(v)}<span className="block font-medium text-fail">Overdue</span></span>;
    if (v == null) return <span className="text-muted">None</span>;
    if (c.key === 'day' || c.date) return <span className="whitespace-nowrap">{formatDate(v)}</span>;
    if (c.key === 'status' && STATUS_STYLE[v]) return <StatusBadge status={v} />;
    if (['importance', 'severity', 'priority'].includes(c.key) && LEVEL_COLORS[v]) return <Tag>{v}</Tag>;
    return c.percent ? `${v}%` : v;
  };
  const doExport = (format) => exportTable({
    format, filename: `${report.id}-report-${today}`, title: report.name, columns, rows,
    subtitle: `${scopeName}. ${report.usesRange ? rangeLabel(days) : `Status on ${formatDate(today)}`}.`,
  });

  return (
    <>
      <PageHeader title="Test reports" description="Choose a report, then export it to PDF, Excel or CSV." />
      <div className="grid items-start gap-5 lg:grid-cols-[13.5rem_minmax(0,1fr)]">
        <nav aria-label="Reports" className="panel sticky top-20 p-2 max-lg:hidden">
          {REPORT_GROUPS.map((g) => (
            <div key={g.label} role="group" aria-label={g.label} className="not-first:mt-3">
              <p className="px-3 py-1 text-xs font-semibold text-muted" aria-hidden>{g.label}</p>
              <ul className="space-y-0.5">
                {g.ids.map((id) => REPORTS.find((r) => r.id === id)).map((r) => <li key={r.id}><button type="button" aria-current={r.id === report.id ? 'page' : undefined} onClick={() => setFilter({ report: r.id })} className={`w-full rounded-lg px-3 py-1.5 text-left font-medium ${r.id === report.id ? 'bg-tint font-semibold text-tint-ink' : 'hover:bg-ink/5'}`}>{r.name}</button></li>)}
              </ul>
            </div>
          ))}
        </nav>
        <Select className="lg:hidden" aria-label="Report" value={report.id} onChange={(id) => setFilter({ report: id })} options={REPORTS.map((r) => ({ value: r.id, label: r.name }))} />
        <div className="panel min-w-0 overflow-hidden">
          <div className="flex flex-wrap items-start justify-between gap-3 p-5">
            <div><h2 className="text-lg font-bold">{report.name}</h2><p className="text-muted">{report.description} {scopeName}.</p></div>
            <div className="flex flex-wrap gap-2">
              {report.usesRange && <Select aria-label="Period" className="!w-auto" value={range} onChange={(v) => setFilter({ days: v })} options={['7', '14', '30', '90'].map((d) => ({ value: d, label: `Last ${d} days` }))} />}
              <ExportMenu formats={['xlsx', 'csv', 'pdf']} onExport={doExport} disabled={!rows.length} />
            </div>
          </div>
          {rows.length > 0 && <div className="px-5 pb-5"><ReportChart chart={chart} rows={rows} /></div>}
          <div className="border-t">
            <DataTable
              key={report.id} caption={report.name} rows={keyed} rowKey="rowId" pageSize={25} dense
              columns={shown.map((c, i) => ({ key: c.key, label: c.label, align: c.number ? 'right' : undefined, pin: i === 0 && c.key !== 'enhancement' ? 'start' : undefined, className: c.key === 'name' ? 'min-w-44' : c.number || ['id', 'severity', 'priority', 'state', 'late'].includes(c.key) ? 'whitespace-nowrap' : 'min-w-24 max-w-64 break-words', render: cell(c) }))}
              empty={<EmptyState icon={BarChart3} title="Nothing to report">{report.id === 'pending' ? 'Every test case has a result.' : report.id.startsWith('defect') ? 'No defects in this scope.' : 'Data appears here once there are test cases and results in this scope.'}</EmptyState>}
            />
          </div>
        </div>
      </div>
    </>
  );
}
