import { CalendarDays } from 'lucide-react';
import { Link } from 'react-router-dom';
import { formatDate, initials, percent } from '../../utils/format';
import { AvatarStack, StatusBar, Tag } from '../common/Status';

/** project.stats comes from summarize(). menu is the actions button. */
export function ProjectCard({ project: p, members, openDefects, menu }) {
  const facts = [['Test cases', p.stats.total], ['Passed', p.stats.passRate == null ? '0%' : percent(p.stats.passRate)], ['Open defects', openDefects]];
  return (
    <li className="panel flex flex-col p-5">
      <div className="flex items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-xl bg-tint text-xs font-bold text-tint-ink" aria-hidden>{(p.key || initials(p.name)).slice(0, 4)}</span>
        <div className="min-w-0 flex-1"><Link to={`/projects/${p.id}`} className="row-link text-[0.9375rem]">{p.name}</Link><p className="text-muted"><Tag>{p.status}</Tag></p></div>
        {menu}
      </div>
      <p className="mt-3 line-clamp-2 flex-1 text-muted">{p.description || 'No description'}</p>
      <dl className="mt-4 grid grid-cols-3 gap-3">
        {facts.map(([label, value]) => <div key={label} className="flex flex-col-reverse"><dt className="text-[0.8125rem] text-muted">{label}</dt><dd className="text-xl font-bold">{value}</dd></div>)}
      </dl>
      <StatusBar summary={p.stats} className="mt-3" />
      <p className="mt-1.5 text-[0.8125rem] text-muted">{p.stats.executed} of {p.stats.total} executed</p>
      <div className="mt-4 flex items-center justify-between gap-3 border-t pt-4">
        <AvatarStack users={members} />
        <span className="flex items-center gap-1.5 text-muted" title="Target date"><CalendarDays size={15} aria-hidden />{formatDate(p.targetDate)}</span>
      </div>
    </li>
  );
}
