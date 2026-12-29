import { useLookup } from '../../hooks/useApp';
import { formatDate, formatDateTime } from '../../utils/format';
import { Avatar, Tag } from '../common/Status';

const LABELS = {
  title: 'Title', severity: 'Severity', priority: 'Priority', type: 'Type', assignedTo: 'Assigned to', dueDate: 'Due date', module: 'Module', environment: 'Environment', caseId: 'Related test case', foundIn: 'Found in build', fixedIn: 'Fixed in build', rootCause: 'Root cause',
  description: 'Description', stepsToReproduce: 'Steps to reproduce', expected: 'Expected result', actual: 'Actual result', attachments: 'Attachments',
};

/** Status moves and edits of a defect in one list, the newest first. */
export function DefectActivity({ defect: d }) {
  const { userName } = useLookup();
  const events = [...d.history.map((h, i) => ({ ...h, first: i === 0 })), ...(d.changes || [])].sort((a, b) => b.at.localeCompare(a.at));
  const show = (field, value) => { if (field === 'assignedTo') return userName(value); if (!value) return 'not set'; return field === 'dueDate' ? formatDate(value) : value; };
  return (
    <ol className="space-y-4">
      {events.map((e) => (
        <li key={e.at + (e.status || 'edit')} className="flex gap-3">
          <Avatar name={userName(e.by)} size="size-8 text-xs" />
          <div className="min-w-0 flex-1">
            <p><span className="font-semibold">{userName(e.by)}</span> <span className="text-muted">{formatDateTime(e.at)}</span></p>
            {e.status && (e.first ? <p>Reported the defect</p> : <p className="flex flex-wrap items-center gap-x-1.5">Moved to <span className="font-semibold"><Tag>{e.status}</Tag></span></p>)}
            {e.note && <p className="mt-1 rounded-lg bg-sunken px-3 py-2 break-words whitespace-pre-line">{e.note}</p>}
            {e.items?.map((c) => <p key={c.field} className="break-words">{'to' in c ? <>{LABELS[c.field]}: <span className="text-muted">{show(c.field, c.from)}</span> to <span className="font-medium">{show(c.field, c.to)}</span></> : `${LABELS[c.field]} edited`}</p>)}
          </div>
        </li>
      ))}
    </ol>
  );
}
