import { useMemo } from 'react';
import { useLookup } from '../../hooks/useApp';
import { byAge, bySeverity, countBy, openPerDay, periodStats } from '../../utils/defects';
import { percent, plural } from '../../utils/format';
import { defectFlow, isOpenDefect } from '../../utils/metrics';
import { Panel } from '../common/Page';
import { StatStrip } from '../common/StatStrip';
import { DefectTrend, OpenDefectsLine, ValueBars } from '../reports/Charts';

const Bars = ({ rows, label, empty }) => (rows.some((r) => r.count) ? <ValueBars rows={rows} labelKey="label" valueKey="count" valueLabel={label} /> : <p className="text-muted">{empty}</p>);

/** defects: the ones that match the filters. days: the period of the charts. */
export default function DefectAnalytics({ defects, days }) {
  const { userName } = useLookup();
  const stats = useMemo(() => periodStats(defects, days), [defects, days]);
  const flow = useMemo(() => defectFlow(defects, days), [defects, days]);
  const backlog = useMemo(() => openPerDay(defects, days), [defects, days]);
  const open = defects.filter(isOpenDefect);
  const average = stats.averageDays == null ? null : Math.round(stats.averageDays * 10) / 10;
  const none = 'There are no open defects.';
  return (
    <div className="mt-5 grid gap-5 xl:grid-cols-12">
      <div className="xl:col-span-12">
        <StatStrip
          items={[
            { label: 'Reported', value: stats.reported, note: 'in this period' }, { label: 'Closed', value: stats.closed, note: 'in this period' },
            { label: 'Average time to close', value: average == null ? 'None' : average === 0 ? 'Same day' : plural(average, 'day'), note: average == null ? 'Nothing closed yet' : 'from reported to closed' },
            { label: 'Fixes reopened', value: stats.reopenRate == null ? 'None' : percent(stats.reopenRate), note: stats.fixed ? `${stats.reopened} of ${plural(stats.fixed, 'fix', 'fixes')}` : 'Nothing fixed yet' },
          ]}
        />
      </div>
      <Panel title="Opened and closed" description="Defects per day" className="xl:col-span-6"><DefectTrend rows={flow} /></Panel>
      <Panel title="Open defects over time" description="At the end of each day" className="xl:col-span-6"><OpenDefectsLine rows={backlog} /></Panel>
      <Panel title="Open by severity" className="xl:col-span-4"><Bars rows={bySeverity(open)} label="Open defects" empty={none} /></Panel>
      <Panel title="Open by age" description="Days since reported" className="xl:col-span-4"><Bars rows={byAge(open)} label="Open defects" empty={none} /></Panel>
      <Panel title="Open by assignee" className="xl:col-span-4"><Bars rows={countBy(open, (d) => userName(d.assignedTo))} label="Open defects" empty={none} /></Panel>
      <Panel title="Open by module" className="xl:col-span-4"><Bars rows={countBy(open, (d) => d.module)} label="Open defects" empty={none} /></Panel>
      <Panel title="Defects by type" description="Open and closed" className="xl:col-span-4"><Bars rows={countBy(defects, (d) => d.type || 'Not set')} label="Defects" empty="No defects match." /></Panel>
      <Panel title="Root causes" description="Of defects that were fixed" className="xl:col-span-4"><Bars rows={countBy(defects.filter((d) => d.rootCause), (d) => d.rootCause)} label="Defects" empty="Set the root cause when you move a defect to Fixed." /></Panel>
    </div>
  );
}
