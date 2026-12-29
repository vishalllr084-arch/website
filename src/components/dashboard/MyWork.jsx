import { ArrowRight, Bug, CheckCircle2, PlayCircle, RotateCcw } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useCurrentUser } from '../../hooks/useApp';
import { DONE_STATUSES } from '../../utils/constants';
import { isOverdue } from '../../utils/defects';
import { plural } from '../../utils/format';
import { groupBy, isOpenDefect } from '../../utils/metrics';

/** What waits for the person who is looking: tests to run, defects to work on and fixes to check. */
export function MyWork({ cycles, runs, defects }) {
  const me = useCurrentUser().id;
  const open = new Map(cycles.filter((c) => c.status !== 'Completed').map((c) => [c.id, c]));
  const tests = [...groupBy(runs.filter((r) => r.assignedTo === me && open.has(r.cycleId) && !DONE_STATUSES.includes(r.status)), (r) => r.cycleId)];
  const mine = defects.filter((d) => isOpenDefect(d) && d.assignedTo === me);
  const late = mine.filter(isOverdue).length;
  const retest = defects.filter((d) => ['Fixed', 'Retest'].includes(d.status) && d.reportedBy === me).length;
  const items = [
    ...tests.slice(0, 3).map(([id, list]) => ({ key: id, icon: PlayCircle, title: `${plural(list.length, 'test')} to run`, note: open.get(id).name, to: `/execution/${id}/run/${list[0].id}` })),
    ...(tests.length > 3 ? [{ key: 'more', icon: PlayCircle, title: `Tests in ${plural(tests.length - 3, 'more cycle')}`, note: 'See all test cycles', to: '/execution' }] : []),
    ...(mine.length ? [{ key: 'defects', icon: Bug, title: `${plural(mine.length, 'open defect')} assigned to you`, note: late ? `${late} overdue` : 'None overdue', alert: late > 0, to: '/defects?view=mine' }] : []),
    ...(retest ? [{ key: 'retest', icon: RotateCcw, title: `${plural(retest, 'defect')} you reported can be retested`, note: 'Fixed, waiting for a check', to: `/defects?view=retest&reporter=${me}` }] : []),
  ];
  if (!items.length) return <p className="flex items-center gap-2 px-5 pb-5 text-muted"><CheckCircle2 size={18} className="text-pass" aria-hidden />Nothing is waiting for you.</p>;
  return (
    <ul className="divide-y divide-line border-t">
      {items.map(({ key, icon: Icon, title, note, alert, to }) => (
        <li key={key}>
          <Link to={to} className="flex items-center gap-3 px-5 py-3 -outline-offset-2 hover:bg-sunken">
            <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-tint text-tint-ink"><Icon size={18} aria-hidden /></span>
            <span className="min-w-0 flex-1"><span className="block font-semibold">{title}</span><span className={`block truncate ${alert ? 'font-medium text-fail' : 'text-muted'}`}>{note}</span></span>
            <ArrowRight size={16} className="shrink-0 text-muted" aria-hidden />
          </Link>
        </li>
      ))}
    </ul>
  );
}
