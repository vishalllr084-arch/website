import { Link } from 'react-router-dom';
import { MAIN_STATUSES } from '../../utils/constants';
import { percent } from '../../utils/format';
import { StatusCells, StatusIcon, STATUS_STYLE } from './Status';

const R = 42;
const LENGTH = 2 * Math.PI * R;

/** Ring split by status, with the pass percentage in the middle. */
export function StatusDonut({ summary, statuses, size = 168 }) {
  const shown = statuses.filter((s) => summary.counts[s]);
  const gap = shown.length > 1 ? 2 : 0;
  let offset = 0;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={`${percent(summary.passRate)} passed. ${shown.map((s) => `${summary.counts[s]} ${s}`).join(', ')}`}>
      <svg viewBox="0 0 100 100" className="size-full -rotate-90" aria-hidden>
        <circle cx="50" cy="50" r={R} fill="none" stroke="var(--line)" strokeWidth="11" />
        {shown.map((s) => {
          const arc = (summary.counts[s] / summary.total) * LENGTH;
          const el = <circle key={s} cx="50" cy="50" r={R} fill="none" stroke={s === 'Not Executed' ? 'var(--line-strong)' : STATUS_STYLE[s].color} strokeWidth="11" strokeDasharray={`${Math.max(arc - gap, 0.5)} ${LENGTH}`} strokeDashoffset={-offset} />;
          offset += arc;
          return el;
        })}
      </svg>
      <div className="absolute inset-0 grid place-content-center text-center">
        <span className="text-3xl leading-none font-bold tracking-tight">{summary.passRate == null ? '0%' : percent(summary.passRate)}</span>
        <span className="mt-1 text-muted">passed</span>
      </div>
    </div>
  );
}

/** Counts per status, without the less common ones that nobody used. linkTo(status) makes each row a link. */
export function StatusLegend({ summary, statuses, linkTo, className = '' }) {
  return (
    <ul className={className}>
      {statuses.filter((s) => summary.counts[s] || MAIN_STATUSES.includes(s)).map((s) => {
        const share = summary.total ? Math.round((summary.counts[s] / summary.total) * 100) : 0;
        const row = <><StatusIcon status={s} /><span className="flex-1 whitespace-nowrap">{s}</span><span className="font-bold tabular-nums">{summary.counts[s]}</span><span className="w-10 text-right text-muted tabular-nums">{share}%</span></>;
        const classes = 'flex items-center gap-2.5 rounded-lg px-2 py-1.5';
        return <li key={s}>{linkTo ? <Link to={linkTo(s)} className={`${classes} hover:bg-ink/5`}>{row}</Link> : <div className={classes}>{row}</div>}</li>;
      })}
    </ul>
  );
}

/** Ring, counts and one square per test, side by side. items: see StatusCells. */
export function StatusOverview({ summary, statuses, items, linkTo, empty }) {
  if (!items.length) return <p className="text-muted">{empty}</p>;
  return (
    <div className="grid items-center gap-x-8 gap-y-5 sm:grid-cols-[auto_minmax(0,1fr)] xl:grid-cols-[auto_15rem_minmax(0,1fr)]">
      <div className="max-sm:justify-self-center"><StatusDonut summary={summary} statuses={statuses} size={148} /></div>
      <StatusLegend summary={summary} statuses={statuses} linkTo={linkTo} />
      <div className="sm:max-xl:col-span-2"><h3 className="mb-2 font-semibold">Test map</h3><StatusCells items={items} /></div>
    </div>
  );
}
