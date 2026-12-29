import { Link } from 'react-router-dom';
import { formatDateTime } from '../../utils/format';
import { AutomatedBy } from './AutomatedBy';
import { StatusBadge } from '../common/Status';

/** history: run history entries, each with its run and cycle. */
export function ExecutionHistory({ history, userName, empty }) {
  if (!history.length) return empty;
  return (
    <ul className="divide-y divide-line">
      {history.map((h) => (
        <li key={`${h.run.id}${h.id}`} className="flex flex-wrap items-start gap-x-4 gap-y-1 py-3">
          <StatusBadge status={h.status} />
          <div className="min-w-0 flex-1">
            <Link className="link" to={`/execution/${h.run.cycleId}/run/${h.run.id}`}>{h.cycle?.name}</Link>
            {h.comment && <p className="line-clamp-4 break-words whitespace-pre-line">{h.comment}</p>}
            <AutomatedBy result={h} />
            <p className="text-muted">{userName(h.by)} on {h.environment}, {formatDateTime(h.at)}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}
