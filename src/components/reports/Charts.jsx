import { Bar, BarChart, CartesianGrid, LabelList, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { MAIN_STATUSES, RUN_STATUSES } from '../../utils/constants';
import { formatDay } from '../../utils/format';
import { STATUS_STYLE } from '../common/Status';

const AXIS = { stroke: 'var(--line-strong)', tick: { fill: 'var(--muted)', fontSize: 12 }, tickLine: false };
const LEGEND = { itemSorter: null, iconType: 'square', iconSize: 10, formatter: (v) => <span style={{ color: 'var(--ink)' }}>{v}</span>, wrapperStyle: { fontSize: 13, paddingTop: 8 } };
const TOOLTIP = {
  cursor: { fill: 'color-mix(in srgb, var(--ink) 6%, transparent)' }, isAnimationActive: false,
  contentStyle: { background: 'var(--surface)', border: '1px solid var(--line-strong)', borderRadius: 8, color: 'var(--ink)', fontSize: 13 }, itemStyle: { color: 'var(--ink)' },
};
// A thin line in the surface color separates touching segments.
const GAP = { stroke: 'var(--surface)', strokeWidth: 1.5, isAnimationActive: false };
const color = (s) => (s === 'Not Executed' ? 'var(--idle)' : STATUS_STYLE[s].color);
// Long labels wrap onto a second line; only very long ones are cut.
const short = (text) => (text.length > 48 ? `${text.slice(0, 47)}\u2026` : text);

const labelWidth = (rows, key) => Math.min(180, Math.max(...rows.map((r) => short(String(r[key])).length)) * 7 + 16);

function Frame({ height, label, children }) {
  return <div role="img" aria-label={label} style={{ height }}><ResponsiveContainer width="100%" height="100%">{children}</ResponsiveContainer></div>;
}

/** Results per day, stacked by status. rows: [{ day, Pass, Fail, Blocked }] */
export function ResultsTrend({ rows, height = 260 }) {
  return (
    <Frame height={height} label="Test results recorded per day">
      <BarChart data={rows} margin={{ left: -18, right: 4, top: 8 }} maxBarSize={28}>
        <CartesianGrid vertical={false} stroke="var(--line)" />
        <XAxis dataKey="day" tickFormatter={formatDay} minTickGap={24} {...AXIS} />
        <YAxis allowDecimals={false} {...AXIS} axisLine={false} />
        <Tooltip {...TOOLTIP} labelFormatter={formatDay} /><Legend {...LEGEND} />
        {['Pass', 'Fail', 'Blocked'].map((s) => <Bar key={s} dataKey={s} stackId="r" fill={color(s)} {...GAP} />)}
      </BarChart>
    </Frame>
  );
}

/** Opened and closed defects per day. rows: [{ day, Opened, Closed }] */
export function DefectTrend({ rows, height = 260 }) {
  return (
    <Frame height={height} label="Defects opened and closed per day">
      <LineChart data={rows} margin={{ left: -18, right: 8, top: 8 }}>
        <CartesianGrid vertical={false} stroke="var(--line)" />
        <XAxis dataKey="day" tickFormatter={formatDay} minTickGap={24} {...AXIS} />
        <YAxis allowDecimals={false} {...AXIS} axisLine={false} />
        <Tooltip {...TOOLTIP} cursor={{ stroke: 'var(--line-strong)' }} labelFormatter={formatDay} /><Legend {...LEGEND} iconType="plainline" iconSize={18} />
        <Line dataKey="Opened" stroke="var(--fail)" strokeWidth={2} dot={false} activeDot={{ r: 5 }} isAnimationActive={false} />
        <Line dataKey="Closed" stroke="var(--pass)" strokeWidth={2} strokeDasharray="6 4" dot={false} activeDot={{ r: 5 }} isAnimationActive={false} />
      </LineChart>
    </Frame>
  );
}

/** Defects open at the end of each day. rows: [{ day, Open }] */
export function OpenDefectsLine({ rows, height = 260 }) {
  return (
    <Frame height={height} label="Open defects at the end of each day">
      <LineChart data={rows} margin={{ left: -18, right: 8, top: 8 }}>
        <CartesianGrid vertical={false} stroke="var(--line)" />
        <XAxis dataKey="day" tickFormatter={formatDay} minTickGap={24} {...AXIS} />
        <YAxis allowDecimals={false} {...AXIS} axisLine={false} />
        <Tooltip {...TOOLTIP} cursor={{ stroke: 'var(--line-strong)' }} labelFormatter={formatDay} />
        <Line dataKey="Open" stroke="var(--chart)" strokeWidth={2} dot={false} activeDot={{ r: 5 }} isAnimationActive={false} />
      </LineChart>
    </Frame>
  );
}

/** One horizontal bar per row, split by status. */
export function StatusBreakdown({ rows, labelKey }) {
  const statuses = RUN_STATUSES.filter((s) => MAIN_STATUSES.includes(s) || rows.some((r) => r[s]));
  return (
    <Frame height={rows.length * 38 + 80} label="Test status breakdown">
      <BarChart data={rows} layout="vertical" margin={{ left: 0, right: 12 }} barSize={18}>
        <CartesianGrid horizontal={false} stroke="var(--line)" />
        <XAxis type="number" allowDecimals={false} {...AXIS} axisLine={false} />
        <YAxis type="category" dataKey={labelKey} width={labelWidth(rows, labelKey)} tickFormatter={short} interval={0} {...AXIS} />
        <Tooltip {...TOOLTIP} /><Legend {...LEGEND} />
        {statuses.map((s) => <Bar key={s} dataKey={s} stackId="r" fill={color(s)} {...GAP} />)}
      </BarChart>
    </Frame>
  );
}

/** Plain horizontal bars with their values. */
export function ValueBars({ rows, labelKey, valueKey, valueLabel, percent }) {
  return (
    <Frame height={rows.length * 34 + 40} label={valueLabel}>
      <BarChart data={rows} layout="vertical" margin={{ left: 0, right: 44 }} barSize={16}>
        <XAxis type="number" hide domain={percent ? [0, 100] : [0, 'dataMax']} />
        <YAxis type="category" dataKey={labelKey} width={labelWidth(rows, labelKey)} tickFormatter={short} interval={0} {...AXIS} />
        <Tooltip {...TOOLTIP} formatter={(v) => (percent ? `${v}%` : v)} />
        <Bar dataKey={valueKey} name={valueLabel} fill="var(--chart)" radius={[0, 4, 4, 0]} isAnimationActive={false}>
          <LabelList dataKey={valueKey} position="right" fill="var(--ink)" fontSize={12} formatter={(v) => (percent ? `${v}%` : v)} />
        </Bar>
      </BarChart>
    </Frame>
  );
}
