import { Ban, Check, CircleDashed, Hourglass, RotateCcw, SkipForward, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { RUN_STATUSES } from '../../utils/constants';
import { summarize } from '../../utils/metrics';
import { initials } from '../../utils/format';

/** Icon and color of each result. The icon means status never depends on color alone. */
export const STATUS_STYLE = {
  Pass: { icon: Check, color: 'var(--pass)', cell: 'bg-pass text-white' },
  Fail: { icon: X, color: 'var(--fail)', cell: 'bg-fail text-white' },
  Blocked: { icon: Ban, color: 'var(--blocked)', cell: 'bg-blocked text-[#161d2e]' },
  Skipped: { icon: SkipForward, color: 'var(--muted)', cell: 'bg-skipped text-white dark:text-[#161d2e]' },
  'In Progress': { icon: Hourglass, color: 'var(--chart)', cell: 'bg-chart text-white' },
  Retest: { icon: RotateCcw, color: 'var(--retest)', cell: 'bg-retest text-white dark:text-[#161d2e]' },
  'Not Executed': { icon: CircleDashed, color: 'var(--idle)', cell: 'border border-dashed !border-line-strong bg-surface text-muted' },
};

const tint = (color, amount) => `color-mix(in srgb, ${color} ${amount}%, transparent)`;

export function StatusBadge({ status }) {
  const { icon: Icon, color } = STATUS_STYLE[status];
  return (
    <span className="inline-flex h-6 items-center gap-1.5 rounded-full border pr-2.5 pl-2 text-xs font-semibold whitespace-nowrap" style={{ background: tint(color, 11), borderColor: tint(color, 38) }}>
      <Icon size={13} strokeWidth={3} style={{ color }} aria-hidden />{status}
    </span>
  );
}

/** The small filled square used in legends. */
export function StatusIcon({ status }) {
  const { icon: Icon, cell } = STATUS_STYLE[status];
  return <span className={`grid size-5 shrink-0 place-items-center rounded-md ${cell}`} aria-hidden>{status !== 'Not Executed' && <Icon size={12} strokeWidth={3} />}</span>;
}

/** Importance, severity and priority share one scale, from red to green. */
export const LEVEL_COLORS = {
  Critical: 'var(--level-critical)', High: 'var(--level-high)', Medium: 'var(--level-medium)', Low: 'var(--level-low)',
  P0: 'var(--level-critical)', P1: 'var(--level-high)', P2: 'var(--level-medium)', P3: 'var(--level-low)',
};

const TONES = {
  New: 'var(--chart)', Open: 'var(--fail)', Reopened: 'var(--fail)', 'In Progress': 'var(--blocked)', Fixed: 'var(--retest)', Retest: 'var(--retest)', Closed: 'var(--pass)', Rejected: 'var(--idle)',
  Active: 'var(--pass)', 'On Hold': 'var(--blocked)', Completed: 'var(--chart)', Archived: 'var(--idle)', Inactive: 'var(--idle)', Planned: 'var(--idle)',
  'Completed with errors': 'var(--blocked)', Failed: 'var(--fail)',
  'To automate': 'var(--blocked)', Automated: 'var(--pass)', 'Manual only': 'var(--idle)',
  'Not started': 'var(--idle)', 'Needs attention': 'var(--fail)', 'All passed': 'var(--pass)',
};

/** A labelled dot for defect, project and cycle states. Importance, severity and priority are white on the color of their level. */
export function Tag({ children }) {
  const level = LEVEL_COLORS[children];
  if (level) return <span className="inline-flex h-6 items-center rounded-md px-2 text-xs font-semibold whitespace-nowrap text-white" style={{ background: level }}>{children}</span>;
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap">
      <span className="size-2 shrink-0 rounded-full" style={{ background: TONES[children] || 'var(--idle)' }} aria-hidden />{children}
    </span>
  );
}

/** The same state as a pill, for places where it can be changed. */
export function StatePill({ children }) {
  const color = TONES[children] || 'var(--idle)';
  return (
    <span className="inline-flex h-6 items-center gap-1.5 rounded-full border px-2.5 text-xs font-semibold whitespace-nowrap" style={{ background: tint(color, 11), borderColor: tint(color, 38) }}>
      <span className="size-2 shrink-0 rounded-full" style={{ background: color }} aria-hidden />{children}
    </span>
  );
}

/** Proportional bar of results. Pair it with visible numbers. */
export function StatusBar({ items, summary = summarize(items), className = '' }) {
  const parts = RUN_STATUSES.filter((s) => summary.counts[s]);
  const text = parts.map((s) => `${summary.counts[s]} ${s}`).join(', ') || 'No tests';
  return (
    <div role="img" aria-label={text} title={text} className={`flex h-2 w-full gap-0.5 overflow-hidden rounded-full ${className}`}>
      {parts.length ? parts.map((s) => <span key={s} style={{ flexGrow: summary.counts[s], background: s === 'Not Executed' ? 'var(--line)' : STATUS_STYLE[s].color }} className="min-w-1 basis-0" />) : <span className="w-full bg-line" />}
    </div>
  );
}

/** One square per test. Every test is visible, and every square is a link. Many tests get smaller squares. */
export function StatusCells({ items }) {
  const small = items.length > 120;
  return (
    <ul className={`flex flex-wrap ${small ? 'gap-1' : 'gap-1.5'}`}>
      {items.map(({ id, status, label, to }) => {
        const { icon: Icon, cell } = STATUS_STYLE[status];
        return (
          <li key={id}>
            <Link to={to} aria-label={`${label}: ${status}`} title={`${label}\n${status}`} className={`grid place-items-center transition-transform hover:scale-115 ${small ? 'size-5 rounded' : 'size-7 rounded-md'} ${cell}`}>
              {status !== 'Not Executed' && <Icon size={small ? 11 : 14} strokeWidth={3} aria-hidden />}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function Avatar({ name, size = 'size-7 text-[0.6875rem]' }) {
  return <span aria-hidden className={`inline-grid shrink-0 place-items-center rounded-full bg-tint font-bold text-tint-ink ${size}`}>{initials(name)}</span>;
}

export function Person({ user, fallback = 'Unassigned' }) {
  if (!user) return <span className="text-muted">{fallback}</span>;
  return <span className="inline-flex items-center gap-2 whitespace-nowrap"><Avatar name={user.name} />{user.name}</span>;
}

/** Overlapping avatars for a group of people. */
export function AvatarStack({ users, max = 4 }) {
  const shown = users.slice(0, max);
  return (
    <span className="flex items-center" role="img" aria-label={users.map((u) => u.name).join(', ')} title={users.map((u) => u.name).join(', ')}>
      {shown.map((u) => <span key={u.id} className="-ml-1.5 rounded-full border-2 !border-surface bg-surface first:ml-0"><Avatar name={u.name} /></span>)}
      {users.length > max && <span className="ml-1.5 text-muted">+{users.length - max}</span>}
    </span>
  );
}

/** The statuses that need attention, as icon and count. */
export function StatusTally({ summary }) {
  const shown = ['Fail', 'Blocked'].filter((s) => summary.counts[s]);
  return <span className="flex gap-3">{shown.map((s) => <span key={s} className="flex items-center gap-1.5 font-semibold tabular-nums" title={`${summary.counts[s]} ${s}`}><StatusIcon status={s} />{summary.counts[s]}<span className="sr-only"> {s}</span></span>)}</span>;
}
