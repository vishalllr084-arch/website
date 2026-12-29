import { useLookup, useScope } from '../../hooks/useApp';
import { DEFECT_STATUSES, DEFECT_TYPES, IMPORTANCE, PRIORITIES } from '../../utils/constants';
import { formatDate } from '../../utils/format';
import { Button } from '../common/Button';
import { SelectField, TextField } from '../common/Fields';
import { FilterChips } from '../common/FilterChips';
import { Drawer } from '../common/Overlay';

const unique = (list) => [...new Set(list.filter(Boolean))].sort((a, b) => a.localeCompare(b));

/** Changes apply straight away, so the list behind the drawer shows their effect. */
export function DefectFilterDrawer({ filters, setFilter, clear, count, onClose }) {
  const { defects, cycles, runs } = useScope();
  const { userName } = useLookup();
  const people = (key) => unique(defects.map((d) => d[key])).map((id) => ({ value: id, label: userName(id) }));
  const found = new Set(defects.map((d) => d.runId).filter(Boolean));
  const withDefects = new Set(runs.filter((r) => found.has(r.id)).map((r) => r.cycleId));
  const select = (key, label, options) => <SelectField label={label} value={filters[key]} onChange={(v) => setFilter({ [key]: v })} options={options} placeholder="Any" />;
  return (
    <Drawer size="sm" title="Filter defects" onClose={onClose} footer={<><Button onClick={clear}>Clear filters</Button><Button variant="primary" onClick={onClose}>Show {count} defects</Button></>}>
      <div className="grid gap-4">
        {select('status', 'Status', DEFECT_STATUSES)}
        <div className="grid grid-cols-2 gap-3">{select('severity', 'Severity', IMPORTANCE)}{select('priority', 'Priority', PRIORITIES)}</div>
        {select('assignee', 'Assigned to', [{ value: 'none', label: 'Unassigned' }, ...people('assignedTo')])}
        {select('reporter', 'Reported by', people('reportedBy'))}
        {select('module', 'Module', unique(defects.map((d) => d.module)))}
        {select('type', 'Type', DEFECT_TYPES)}
        {select('environment', 'Environment', unique(defects.map((d) => d.environment)))}
        {select('cycle', 'Found in test cycle', cycles.filter((c) => withDefects.has(c.id)).map((c) => ({ value: c.id, label: `${c.id} ${c.name}` })))}
        <div className="grid grid-cols-2 gap-3">
          <TextField type="date" label="Reported from" value={filters.from} onChange={(v) => setFilter({ from: v })} />
          <TextField type="date" label="Reported to" value={filters.to} onChange={(v) => setFilter({ to: v })} />
        </div>
      </div>
    </Drawer>
  );
}

export function DefectFilterChips({ filters: f, setFilter, clear }) {
  const { userName } = useLookup();
  const { cycles } = useScope({ allProjects: true });
  const person = (v) => v && (v === 'none' ? 'Unassigned' : userName(v));
  return (
    <FilterChips
      onRemove={(key) => setFilter({ [key]: '' })} onClear={clear}
      chips={[
        ['status', 'Status', f.status], ['severity', 'Severity', f.severity], ['priority', 'Priority', f.priority], ['assignee', 'Assigned to', person(f.assignee)], ['reporter', 'Reported by', person(f.reporter)],
        ['module', 'Module', f.module], ['type', 'Type', f.type], ['environment', 'Environment', f.environment], ['cycle', 'Test cycle', f.cycle && (cycles.find((c) => c.id === f.cycle)?.name || f.cycle)],
        ['from', 'Reported from', f.from && formatDate(f.from)], ['to', 'Reported to', f.to && formatDate(f.to)],
      ]}
    />
  );
}
