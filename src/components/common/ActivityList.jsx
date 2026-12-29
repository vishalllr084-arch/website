import { useMemo } from 'react';
import { useData } from '../../context/dataStore';
import { useLookup } from '../../hooks/useApp';
import { timeAgo } from '../../utils/format';
import { Avatar } from './Status';

/** Recent activity for one record (entityId) or one project (projectId). */
export function ActivityList({ entityId, projectId, limit = 15 }) {
  const activity = useData((s) => s.activity);
  const { userName } = useLookup();
  const items = useMemo(() => activity
    .filter((a) => (entityId ? a.entityId === entityId : a.projectId === projectId))
    .sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit), [activity, entityId, projectId, limit]);
  if (!items.length) return <p className="text-muted">No activity yet.</p>;
  return (
    <ul className="space-y-3">
      {items.map((a) => (
        <li key={a.id} className="flex gap-3">
          <Avatar name={userName(a.userId)} />
          <p className="min-w-0 break-words">
            <span className="font-semibold">{userName(a.userId)}</span> {a.action} {entityId ? '' : <>{a.entityId} <span className="text-muted">{a.label}</span></>}
            {a.detail && <span>{entityId ? '' : ', '}{a.detail}</span>} <span className="text-muted">{timeAgo(a.at)}</span>
          </p>
        </li>
      ))}
    </ul>
  );
}
