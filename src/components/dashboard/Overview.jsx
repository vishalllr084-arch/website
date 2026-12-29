import { Bug, FolderKanban, Layers, ListChecks } from 'lucide-react';
import { Link } from 'react-router-dom';
import { CASE_STATUSES } from '../../utils/constants';
import { percent, plural } from '../../utils/format';
import { StatusDonut, StatusLegend } from '../common/StatusSummary';
import { StatusWall } from './StatusWall';

/** The state of all testing in one place: the results, every test case as a square, and how much there is of everything. */
export function Overview({ projects, suites, cases, open, total, automation }) {
  const facts = [
    { label: 'Projects', value: projects.length, note: `${projects.filter((p) => p.status === 'Active').length} active`, icon: FolderKanban, to: '/projects' },
    { label: 'Test suites', value: suites.length, note: plural(new Set(suites.map((s) => s.module)).size, 'module'), icon: Layers, to: '/suites' },
    { label: 'Test cases', value: cases.length, note: `${total.executed} executed${automation.automated ? `, ${percent(automation.share)} automated` : ''}`, icon: ListChecks, to: '/cases' },
    { label: 'Open defects', value: open.length, note: `${open.filter((d) => d.severity === 'Critical').length} critical`, icon: Bug, to: '/defects?view=open' },
  ];
  return (
    <div className="deck overflow-hidden" data-theme="dark">
      <div className="grid lg:grid-cols-[22rem_minmax(0,1fr)] xl:grid-cols-[27.5rem_minmax(0,1fr)]">
        <section className="p-5 sm:p-6 max-lg:border-b lg:border-r">
          <h2 className="text-base font-bold">Pass percentage</h2>
          <p className="text-muted">{total.executed ? `${total.counts.Pass} of ${total.executed} executed tests passed` : 'Nothing executed yet'}</p>
          <div className="mt-5 flex flex-col items-center gap-x-5 gap-y-4 sm:flex-row lg:max-xl:flex-col xl:flex-row">
            <StatusDonut summary={total} statuses={CASE_STATUSES} size={156} />
            <StatusLegend className="w-full" summary={total} statuses={CASE_STATUSES} linkTo={(s) => `/cases?status=${encodeURIComponent(s)}`} />
          </div>
          <div className="mt-5">
            <div className="mb-2 flex justify-between"><h3 className="font-semibold">Execution progress</h3><span className="font-semibold">{percent(total.progress)}</span></div>
            <div className="h-2 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full bg-brand" style={{ width: `${total.progress}%` }} /></div>
          </div>
        </section>
        <section className="min-w-0">
          <div className="px-5 pt-5 pb-3 sm:px-6 sm:pt-6"><h2 className="text-base font-bold">Test map</h2><p className="text-muted">Each square is a test case. Select one to open it.</p></div>
          <StatusWall projects={projects} cases={cases} />
        </section>
      </div>
      <ul className="grid grid-cols-2 border-t lg:grid-cols-4">
        {facts.map(({ label, value, note, icon: Icon, to }) => (
          <li key={label} className="shadow-[1px_1px_0_var(--line)]">
            <Link to={to} className="flex h-full items-center gap-4 px-5 py-4 -outline-offset-2 transition-colors hover:bg-page sm:px-6">
              <Icon size={20} className="shrink-0 text-muted max-sm:hidden" aria-hidden />
              <span className="text-[1.75rem] leading-9 font-bold tracking-tight">{value}</span>
              <span className="min-w-0"><span className="block font-semibold">{label}</span><span className="block text-[0.8125rem] text-muted">{note}</span></span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
