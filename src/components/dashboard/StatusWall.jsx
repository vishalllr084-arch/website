import { Link } from 'react-router-dom';
import { percent } from '../../utils/format';
import { summarize } from '../../utils/metrics';
import { StatusCells } from '../common/Status';

/** Every test case as one square, grouped by project. */
export function StatusWall({ projects, cases }) {
  return (
    <ul className="max-h-[32rem] divide-y divide-line overflow-y-auto border-t lg:max-h-80">
      {projects.map((p) => {
        const mine = cases.filter((c) => c.projectId === p.id);
        const stats = summarize(mine);
        return (
          <li key={p.id} className="grid grid-cols-[1fr_auto] items-center gap-x-5 gap-y-2.5 px-5 py-4 sm:px-6 md:grid-cols-[12rem_minmax(0,1fr)_auto]">
            <div className="min-w-0">
              <Link to={`/projects/${p.id}`} className="row-link">{p.name}</Link>
              <p className="text-muted">{stats.executed} of {stats.total} executed</p>
            </div>
            <div className="max-md:order-3 max-md:col-span-2">
              {mine.length ? <StatusCells items={mine.map((c) => ({ id: c.id, status: c.status, label: `${c.id} ${c.name}`, to: `/cases/${c.id}` }))} /> : <p className="text-muted">No test cases yet</p>}
            </div>
            <p className="text-right"><span className="text-lg font-bold">{stats.passRate == null ? '0%' : percent(stats.passRate)}</span><span className="block text-xs text-muted">passed</span></p>
          </li>
        );
      })}
    </ul>
  );
}
