import { CalendarClock } from 'lucide-react';
import { isOverdue } from '../../utils/defects';
import { formatDate } from '../../utils/format';

export function DueDate({ defect: d, empty = <span className="text-muted">Not set</span> }) {
  if (!d.dueDate) return empty;
  if (!isOverdue(d)) return <span className="whitespace-nowrap">{formatDate(d.dueDate)}</span>;
  return <span className="inline-flex items-center gap-1.5 font-semibold whitespace-nowrap text-fail"><CalendarClock size={14} aria-hidden />{formatDate(d.dueDate)}<span className="sr-only"> overdue</span></span>;
}
