import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { NeedsProject } from '../../components/common/Feedback';
import { Select } from '../../components/common/Fields';
import { PageHeader, Panel } from '../../components/common/Page';
import { StatusBadge, StatusBar } from '../../components/common/Status';
import { MyWork } from '../../components/dashboard/MyWork';
import { OpenCycles } from '../../components/dashboard/OpenCycles';
import { Overview } from '../../components/dashboard/Overview';
import { DefectTrend, ResultsTrend, ValueBars } from '../../components/reports/Charts';
import { useCan, useLookup, useScope } from '../../hooks/useApp';
import { automationStats } from '../../utils/automation';
import { DEFECT_STATUSES } from '../../utils/constants';
import { lastDays, percent, timeAgo } from '../../utils/format';
import { attemptsOf, defectFlow, isOpenDefect, resultsPerDay, summarize } from '../../utils/metrics';

function ResultList({ attempts, cases, userName, empty }) {
  if (!attempts.length) return <p className="px-5 pb-5 text-muted">{empty}</p>;
  return (
    <ul className="divide-y divide-line border-t">
      {attempts.map((a) => (
        <li key={a.run.id + a.id} className="flex items-center gap-3 px-5 py-2.5">
          <div className="min-w-0 flex-1">
            <Link to={`/execution/${a.cycleId}/run/${a.run.id}`} className="row-link block truncate">{cases.get(a.caseId)?.name}</Link>
            <p className="truncate text-muted">{a.caseId}, {userName(a.by)}, {timeAgo(a.at)}</p>
          </div>
          <StatusBadge status={a.status} />
        </li>
      ))}
    </ul>
  );
}

function ProjectTable({ projects, suites, cases, open }) {
  const heads = ['Project', 'Suites', 'Test cases', 'Passed', 'Failed', 'Blocked', 'Not executed', 'Pass %', 'Open defects', 'Progress'];
  return (
    <div className="overflow-x-auto border-t">
      <table className="w-full text-left">
        <thead className="border-b text-[0.8125rem] text-muted"><tr>{heads.map((h, i) => <th key={h} className={`h-10 px-4 font-semibold whitespace-nowrap first:pl-5 last:pr-5 ${i > 0 && i < 9 ? 'text-right' : ''}`}>{h}</th>)}</tr></thead>
        <tbody className="divide-y divide-line">
          {projects.map((p) => {
            const s = summarize(cases.filter((c) => c.projectId === p.id));
            const cells = [suites.filter((x) => x.projectId === p.id).length, s.total, s.counts.Pass, s.counts.Fail, s.counts.Blocked, s.total - s.executed, percent(s.passRate), open.filter((d) => d.projectId === p.id).length];
            return (
              <tr key={p.id} className="hover:bg-sunken">
                <td className="py-3 pr-4 pl-5 whitespace-nowrap"><Link className="row-link" to={`/projects/${p.id}`}>{p.name}</Link></td>
                {cells.map((v, i) => <td key={heads[i + 1]} className="px-4 py-3 text-right whitespace-nowrap tabular-nums">{v}</td>)}
                <td className="min-w-44 py-3 pr-5 pl-4"><StatusBar summary={s} /></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default function Dashboard() {
  const { projects, suites, cases, cycles, runs, defects } = useScope();
  const { userName } = useLookup();
  const canCreate = useCan()('projects.manage');
  const [range, setRange] = useState('14');
  const caseById = useMemo(() => new Map(cases.map((c) => [c.id, c])), [cases]);
  const attempts = useMemo(() => attemptsOf(runs).sort((a, b) => b.at.localeCompare(a.at)), [runs]);
  const days = lastDays(Number(range));
  // "Failed" means still failing: a test that has since passed is not listed.
  const failing = attempts.filter((a) => a.status === 'Fail' && a.run.status === 'Fail' && a.run.executedAt === a.at);
  const open = defects.filter(isOpenDefect);
  const total = summarize(cases);
  const automation = automationStats(cases);

  if (!projects.length) {
    return (
      <>
        <PageHeader title="Dashboard" />
        <div className="panel"><NeedsProject canCreate={canCreate} /></div>
      </>
    );
  }
  return (
    <>
      <PageHeader
        title="Dashboard" description="Where testing stands across your projects."
        actions={<Select aria-label="Chart period" className="!w-auto" value={range} onChange={setRange} options={[{ value: '7', label: 'Charts: last 7 days' }, { value: '14', label: 'Charts: last 14 days' }, { value: '30', label: 'Charts: last 30 days' }]} />}
      />
      <div className="grid gap-5 xl:grid-cols-12">
        <div className="min-w-0 xl:col-span-12"><Overview {...{ projects, suites, cases, open, total, automation }} /></div>

        <Panel title="My work" flush className="xl:col-span-5"><MyWork {...{ cycles, runs, defects }} /></Panel>
        <Panel title="Open test cycles" flush className="xl:col-span-7" actions={<Link className="link" to="/execution">See all</Link>}><OpenCycles cycles={cycles} runs={runs} /></Panel>

        <Panel title="Test execution" description="Results recorded per day" className="xl:col-span-6"><ResultsTrend rows={resultsPerDay(attempts, days)} height={250} /></Panel>

        <Panel title="Defect tracking" description="Opened and closed per day" className="xl:col-span-6"><DefectTrend rows={defectFlow(defects, days)} height={250} /></Panel>

        <Panel title="Recent failed tests" flush className="xl:col-span-4" actions={<Link className="link" to="/cases?status=Fail">See all</Link>}><ResultList attempts={failing.slice(0, 5)} cases={caseById} userName={userName} empty="No test is failing right now." /></Panel>
        <Panel title="Recent executions" flush className="xl:col-span-4" actions={<Link className="link" to="/execution">See cycles</Link>}><ResultList attempts={attempts.slice(0, 5)} cases={caseById} userName={userName} empty="Nothing has been executed yet." /></Panel>
        <Panel title="Open defects by status" className="xl:col-span-4" actions={<Link className="link" to="/defects?view=open">See all</Link>}>
          {open.length ? <ValueBars rows={DEFECT_STATUSES.map((status) => ({ status, count: open.filter((d) => d.status === status).length })).filter((r) => r.count)} labelKey="status" valueKey="count" valueLabel="Defects" /> : <p className="text-muted">There are no open defects.</p>}
        </Panel>

        <Panel title="Project statistics" flush className="xl:col-span-12"><ProjectTable {...{ projects, suites, cases, open }} /></Panel>
      </div>
    </>
  );
}
