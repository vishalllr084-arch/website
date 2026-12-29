import { Link } from 'react-router-dom';
import { dayKey, plural } from '../../utils/format';
import { groupBy, summarize } from '../../utils/metrics';
import { StatusBar } from '../common/Status';

const DAY = 86400000;
const daysUntil = (day) => Math.round((new Date(`${day}T00:00:00`) - new Date(`${dayKey()}T00:00:00`)) / DAY);

function TimeLeft({ endDate, finished }) {
  if (!endDate) return <span className="text-muted">No end date</span>;
  const days = daysUntil(endDate);
  if (finished) return <span className="text-muted">All executed</span>;
  if (days < 0) return <span className="font-semibold text-fail">{plural(-days, 'day')} late</span>;
  return <span className={days < 3 ? 'font-semibold' : 'text-muted'}>{days === 0 ? 'Ends today' : `${plural(days, 'day')} left`}</span>;
}

/** The test cycles that are still running, the ones that end first at the top. */
export function OpenCycles({ cycles, runs }) {
  const byCycle = groupBy(runs, (r) => r.cycleId);
  const open = cycles.filter((c) => c.status !== 'Completed' && !c.direct).sort((a, b) => (a.endDate || '9').localeCompare(b.endDate || '9') || b.createdAt.localeCompare(a.createdAt)).slice(0, 4);
  if (!open.length) return <p className="px-5 pb-5 text-muted">No test cycle is open.</p>;
  return (
    <ul className="divide-y divide-line border-t">
      {open.map((c) => {
        const s = summarize(byCycle.get(c.id) || []);
        return (
          <li key={c.id} className="px-5 py-3">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4"><Link to={`/execution/${c.id}`} className="row-link min-w-0 break-words">{c.name}</Link><TimeLeft endDate={c.endDate} finished={s.total > 0 && s.executed + s.counts.Skipped === s.total} /></div>
            <StatusBar summary={s} className="mt-2" />
            <p className="mt-1.5 text-muted">{s.executed} of {s.total} executed{s.counts.Fail > 0 && `, ${s.counts.Fail} failed`}{s.counts.Blocked > 0 && `, ${s.counts.Blocked} blocked`}</p>
          </li>
        );
      })}
    </ul>
  );
}
