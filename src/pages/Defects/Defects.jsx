import { lazy, Suspense, useMemo, useState } from 'react';
import { Bug, CalendarClock, CircleAlert, Kanban, List, Pencil, Plus, RotateCcw, SlidersHorizontal, UserCheck, UserX, X } from 'lucide-react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Button } from '../../components/common/Button';
import { DataTable } from '../../components/common/DataTable';
import { ExportMenu } from '../../components/common/ExportMenu';
import { EmptyState, NeedsProject } from '../../components/common/Feedback';
import { Select } from '../../components/common/Fields';
import { PageHeader, SEARCH, SearchInput, Tabs, Toolbar, ViewSwitch } from '../../components/common/Page';
import { QuickViews } from '../../components/common/QuickViews';
import { SavedViews } from '../../components/common/SavedViews';
import { Tag } from '../../components/common/Status';
import { BulkDefectModal } from '../../components/defects/BulkDefectModal';
import { DefectBoard } from '../../components/defects/DefectBoard';
import { DefectFilterChips, DefectFilterDrawer } from '../../components/defects/DefectFilters';
import { DefectForm } from '../../components/defects/DefectForm';
import { BulkDefectStatusMenu, DefectAssignMenu, DefectStatusMenu } from '../../components/defects/DefectStatus';
import { DueDate } from '../../components/defects/DueDate';
import { RetestHint } from '../../components/defects/RetestHint';
import { useUi } from '../../context/uiStore';
import { useCan, useCreateIntent, useCurrentUser, useLookup, useScope, useUrlFilters } from '../../hooks/useApp';
import { exportDefectReport } from '../../services/defectReport';
import { exportTable } from '../../services/importExport';
import { DEFECT_STATUSES, IMPORTANCE, PRIORITIES } from '../../utils/constants';
import { DEFECT_FILTERS, DEFECT_VIEWS, filterDefects, latestResults } from '../../utils/defects';
import { dayKey, formatDate, lastDays, plural } from '../../utils/format';
import { isOpenDefect } from '../../utils/metrics';

const DefectAnalytics = lazy(() => import('../../components/defects/DefectAnalytics'));

const VIEWS = [
  { id: 'open', label: 'Open', icon: Bug }, { id: 'critical', label: 'Critical', icon: CircleAlert }, { id: 'overdue', label: 'Overdue', icon: CalendarClock },
  { id: 'unassigned', label: 'Unassigned', icon: UserX }, { id: 'mine', label: 'Assigned to me', icon: UserCheck }, { id: 'retest', label: 'To retest', icon: RotateCcw },
];

const COLUMNS = [['id', 'Defect ID'], ['title', 'Title'], ['project', 'Project'], ['module', 'Module'], ['caseId', 'Test case'], ['severity', 'Severity'], ['priority', 'Priority'], ['status', 'Status'], ['assignee', 'Assigned to'], ['reporter', 'Reported by'], ['created', 'Created'], ['dueDate', 'Due date']];
const MORE_COLUMNS = [['type', 'Type'], ['environment', 'Environment'], ['foundIn', 'Found in build'], ['fixedIn', 'Fixed in build'], ['rootCause', 'Root cause'], ['rejectReason', 'Reject reason'], ['duplicateOf', 'Duplicate of'], ['closed', 'Closed'], ['description', 'Description'], ['stepsToReproduce', 'Steps to reproduce'], ['expected', 'Expected result'], ['actual', 'Actual result']];

export default function Defects() {
  const { defects, runs, accessible, projectId } = useScope();
  const { filters: raw, setFilter, clear } = useUrlFilters(DEFECT_FILTERS);
  // Older links ask for the open defects with the status filter.
  const filters = useMemo(() => (raw.status === 'open' ? { ...raw, status: '', view: 'open' } : raw), [raw]);
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'analytics' ? 'analytics' : 'defects';
  const range = ['14', '30', '90'].includes(params.get('days')) ? params.get('days') : '30';
  const setParam = (key, value) => setParams((prev) => { const next = new URLSearchParams(prev); if (value) next.set(key, value); else next.delete(key); return next; }, { replace: true });
  const board = useUi((s) => s.defectView) === 'board';
  const setView = useUi((s) => s.setDefectView);
  const lookup = useLookup();
  const me = useCurrentUser().id;
  const can = useCan();
  const navigate = useNavigate();
  const { search } = useLocation();
  const [dialog, setDialog] = useState(''); // 'create' | 'filters' | 'update'
  const [picked, setPicked] = useState([]);
  useCreateIntent(() => setDialog('create'));

  const today = dayKey();
  const days = useMemo(() => lastDays(Number(range)), [range, today]); // eslint-disable-line react-hooks/exhaustive-deps -- today moves the window at midnight
  const latest = useMemo(() => latestResults(runs), [runs]);
  const rows = useMemo(() => {
    const cycles = new Map(runs.map((r) => [r.id, r.cycleId]));
    return filterDefects(defects, filters, { me, cycleOf: (run) => cycles.get(run) });
  }, [defects, runs, filters, me]);

  const edit = can('defects.edit');
  const active = Object.values(filters).some(Boolean);
  const more = DEFECT_FILTERS.filter((k) => !['q', 'view'].includes(k) && filters[k]).length;
  const from = { state: { from: search } }; // so its page leads back to this list with these filters
  const show = (id) => navigate(`/defects/${id}`, from);
  const chosen = rows.filter((d) => picked.includes(d.id));
  const link = (d) => <Link to={`/defects/${d.id}`} {...from} className="row-link">{d.title}</Link>;

  const columns = [
    { key: 'id', label: 'ID', className: 'whitespace-nowrap text-muted' },
    { key: 'title', label: 'Defect', className: 'min-w-64', render: (d) => <>{link(d)}<span className="block text-muted">{lookup.projectName(d.projectId)}, {d.module}{d.caseId && <>, <Link className="link whitespace-nowrap" to={`/cases/${d.caseId}`}>{d.caseId}</Link></>}</span></> },
    { key: 'severity', label: 'Severity', sort: (d) => IMPORTANCE.indexOf(d.severity), render: (d) => <Tag>{d.severity}</Tag> },
    { key: 'priority', label: 'Priority', render: (d) => <Tag>{d.priority}</Tag> },
    { key: 'status', label: 'Status', sort: (d) => DEFECT_STATUSES.indexOf(d.status), render: (d) => <><DefectStatusMenu defect={d} /><RetestHint defect={d} latest={latest} /></> },
    { key: 'assignedTo', label: 'Assigned to', sort: (d) => (d.assignedTo ? lookup.userName(d.assignedTo) : ''), render: (d) => <DefectAssignMenu defect={d} /> },
    { key: 'dueDate', label: 'Due', render: (d) => <DueDate defect={d} /> },
    { key: 'createdAt', label: 'Created', className: 'whitespace-nowrap', render: (d) => formatDate(d.createdAt) },
  ];
  const doExport = (format) => (format === 'defects'
    ? exportDefectReport({ defects: rows, scopeName: projectId ? lookup.projectName(projectId) : 'All projects', filtered: active, userName: lookup.userName })
    : exportTable({
      format, filename: 'defects', title: 'Defects', subtitle: plural(rows.length, 'defect'),
      columns: [...COLUMNS, ...(format === 'pdf' ? [] : MORE_COLUMNS)].map(([key, label]) => ({ key, label })),
      rows: rows.map((d) => ({ ...d, project: lookup.projectName(d.projectId), assignee: lookup.userName(d.assignedTo), reporter: lookup.userName(d.reportedBy), created: dayKey(d.createdAt), closed: d.closedAt ? dayKey(d.closedAt) : '' })),
    }));
  const report = edit && accessible.length > 0 && <Button variant="primary" icon={Plus} onClick={() => setDialog('create')}>Report defect</Button>;
  const filter = (key, label, options, any) => <Select aria-label={label} value={filters[key]} onChange={(v) => setFilter({ [key]: v, ...(key === 'status' && { view: '' }) })} options={options} placeholder={any} className="!w-auto max-md:hidden" />;
  const empty = defects.length
    ? <EmptyState icon={Bug} title="No defects match" action={<Button onClick={clear}>Clear filters</Button>} />
    : !accessible.length ? <NeedsProject canCreate={can('projects.manage')} /> : <EmptyState icon={Bug} title="No defects reported" action={report}>Report one here, or from a failed test.</EmptyState>;

  return (
    <>
      <PageHeader title="Defect management" description={`${defects.filter(isOpenDefect).length} open of ${plural(defects.length, 'defect')}`} actions={report} />
      {defects.length > 0 && <QuickViews items={VIEWS.map((v) => ({ ...v, count: defects.filter((d) => DEFECT_VIEWS[v.id](d, me)).length }))} value={filters.view} onChange={(view) => setFilter({ view, status: '' })} />}
      <div className="panel overflow-hidden">
        <Tabs className="px-5" value={tab} onChange={(t) => setParam('tab', t === 'analytics' && t)} tabs={[{ id: 'defects', label: 'Defects', count: rows.length }, { id: 'analytics', label: 'Analytics' }]} />
        <Toolbar>
          {chosen.length > 0 && tab === 'defects' && !board ? (
            <>
              <span className="mr-2 font-semibold">{chosen.length} selected</span>
              <BulkDefectStatusMenu defects={chosen} onDone={() => setPicked([])} />
              <Button icon={Pencil} onClick={() => setDialog('update')}>Assign or update</Button>
              <Button variant="ghost" icon={X} onClick={() => setPicked([])}>Clear selection</Button>
            </>
          ) : (
            <>
              <SearchInput value={filters.q} onChange={(q) => setFilter({ q })} placeholder="Search defects" className={SEARCH} />
              {filter('status', 'Status', DEFECT_STATUSES, 'Any status')}
              {filter('severity', 'Severity', IMPORTANCE, 'Any severity')}
              {filter('priority', 'Priority', PRIORITIES, 'Any priority')}
              <Button icon={SlidersHorizontal} onClick={() => setDialog('filters')}>Filters{more > 0 && <span className="rounded-full bg-brand px-1.5 text-xs leading-5 text-on-brand">{more}</span>}</Button>
              <SavedViews page="defects" keys={DEFECT_FILTERS} filters={filters} setFilter={setFilter} />
              <span className="ml-auto" />
              {tab === 'analytics'
                ? <Select aria-label="Chart period" className="!w-auto" value={range} onChange={(v) => setParam('days', v)} options={['14', '30', '90'].map((d) => ({ value: d, label: `Last ${d} days` }))} />
                : <ViewSwitch label="View" value={board ? 'board' : 'list'} onChange={setView} options={[{ id: 'list', label: 'List', icon: List }, { id: 'board', label: 'Board', icon: Kanban }]} />}
              <ExportMenu formats={['defects', 'xlsx', 'csv', 'pdf']} onExport={doExport} disabled={!rows.length} />
            </>
          )}
        </Toolbar>
        <DefectFilterChips filters={filters} setFilter={setFilter} clear={clear} />
        {tab === 'defects' && (!board || !rows.length
          ? <DataTable caption="Defects" rows={rows} columns={columns} onRowClick={(d) => show(d.id)} initialSort={{ key: 'createdAt', desc: true }} selection={edit ? { selected: chosen.map((d) => d.id), onChange: setPicked } : undefined} empty={empty} />
          : <DefectBoard defects={rows} latest={latest} renderLink={link} />)}
        {tab === 'analytics' && !rows.length && empty}
      </div>
      {tab === 'analytics' && rows.length > 0 && <Suspense fallback={null}><DefectAnalytics defects={rows} days={days} /></Suspense>}
      {dialog === 'create' && <DefectForm onClose={() => setDialog('')} onSaved={(d) => show(d.id)} />}
      {dialog === 'filters' && <DefectFilterDrawer filters={filters} setFilter={setFilter} clear={clear} count={rows.length} onClose={() => setDialog('')} />}
      {dialog === 'update' && <BulkDefectModal defects={chosen} onClose={() => setDialog('')} onDone={() => { setDialog(''); setPicked([]); }} />}
    </>
  );
}
