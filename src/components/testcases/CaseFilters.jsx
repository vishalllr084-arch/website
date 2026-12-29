import { useLookup, useScope, useModules } from '../../hooks/useApp';
import { useData } from '../../context/dataStore';
import { AUTOMATION_STATES, CASE_STATUSES, IMPORTANCE, PRIORITIES, TEST_TYPES } from '../../utils/constants';
import { enhancementKey, enhancementNames } from '../../utils/enhancements';
import { dayKey, formatDate } from '../../utils/format';
import { Button } from '../common/Button';
import { SelectField, TextField } from '../common/Fields';
import { FilterChips } from '../common/FilterChips';
import { Drawer } from '../common/Overlay';

export const CASE_FILTERS = ['q', 'status', 'module', 'priority', 'importance', 'type', 'suite', 'enhancement', 'assignee', 'environment', 'automation', 'from', 'to'];

export function filterCases(cases, f) {
  const words = f.q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return cases.filter((c) => {
    if (words.length) {
      const hay = `${c.id} ${c.name} ${c.module} ${c.subModule} ${c.enhancement || ''} ${c.scenario} ${c.description}`.toLowerCase();
      if (!words.every((w) => hay.includes(w))) return false;
    }
    return (!f.status || c.status === f.status) && (!f.module || c.module === f.module) && (!f.priority || c.priority === f.priority)
      && (!f.importance || c.importance === f.importance) && (!f.type || c.type === f.type) && (!f.environment || c.environment === f.environment)
      && (!f.suite || (f.suite === 'none' ? !c.suiteId : c.suiteId === f.suite))
      && (!f.enhancement || enhancementKey(c.enhancement) === (f.enhancement === 'none' ? '' : enhancementKey(f.enhancement)))
      && (!f.automation || (f.automation === 'none' ? !c.automation : c.automation === f.automation))
      && (!f.assignee || (f.assignee === 'none' ? !c.assignedTo : c.assignedTo === f.assignee))
      && (!f.from || dayKey(c.createdAt) >= f.from) && (!f.to || dayKey(c.createdAt) <= f.to);
  });
}

/** Changes apply straight away, so the table behind the drawer shows their effect. */
export function CaseFilterDrawer({ filters, setFilter, clear, count, onClose }) {
  const { suites, projects, cases } = useScope();
  const users = useData((s) => s.users);
  const modules = Object.keys(useModules());
  const environments = [...new Set(projects.flatMap((p) => p.environments.map((e) => e.name)))];
  const select = (key, label, options) => <SelectField label={label} value={filters[key]} onChange={(v) => setFilter({ [key]: v })} options={options} placeholder="Any" />;
  return (
    <Drawer size="sm" title="Filter test cases" onClose={onClose} footer={<><Button onClick={clear}>Clear filters</Button><Button variant="primary" onClick={onClose}>Show {count} test cases</Button></>}>
      <div className="grid gap-4">
        {select('status', 'Status', CASE_STATUSES)}
        {select('module', 'Module', modules)}
        {select('suite', 'Test suite', [{ value: 'none', label: 'No suite' }, ...suites.map((s) => ({ value: s.id, label: s.name }))])}
        {select('enhancement', 'Enhancement', [{ value: 'none', label: 'No enhancement' }, ...enhancementNames(cases)])}
        <div className="grid grid-cols-2 gap-3">{select('priority', 'Priority', PRIORITIES)}{select('importance', 'Importance', IMPORTANCE)}</div>
        {select('type', 'Test type', TEST_TYPES)}
        {select('assignee', 'Assigned to', [{ value: 'none', label: 'Unassigned' }, ...users.map((u) => ({ value: u.id, label: u.name }))])}
        {select('environment', 'Environment', environments)}
        {select('automation', 'Automation', [{ value: 'none', label: 'Not decided' }, ...AUTOMATION_STATES])}
        <div className="grid grid-cols-2 gap-3">
          <TextField type="date" label="Created from" value={filters.from} onChange={(v) => setFilter({ from: v })} />
          <TextField type="date" label="Created to" value={filters.to} onChange={(v) => setFilter({ to: v })} />
        </div>
      </div>
    </Drawer>
  );
}

export function CaseFilterChips({ filters: f, setFilter, clear }) {
  const { suiteName, userName } = useLookup();
  const or = (value, none, text = value) => value && (value === 'none' ? none : text);
  return (
    <FilterChips
      onRemove={(key) => setFilter({ [key]: '' })} onClear={clear}
      chips={[
        ['status', 'Status', f.status], ['module', 'Module', f.module], ['suite', 'Test suite', or(f.suite, 'No suite', suiteName(f.suite))], ['enhancement', 'Enhancement', or(f.enhancement, 'None')],
        ['priority', 'Priority', f.priority], ['importance', 'Importance', f.importance], ['type', 'Test type', f.type], ['assignee', 'Assigned to', or(f.assignee, 'Unassigned', userName(f.assignee))],
        ['environment', 'Environment', f.environment], ['automation', 'Automation', or(f.automation, 'Not decided')], ['from', 'Created from', f.from && formatDate(f.from)], ['to', 'Created to', f.to && formatDate(f.to)],
      ]}
    />
  );
}
