import { useMemo, useState } from 'react';
import { Bot, CircleHelp, FileCode2, FileDown, Hand, ListTodo, Upload, X } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '../../components/common/Button';
import { DataTable } from '../../components/common/DataTable';
import { ExportMenu } from '../../components/common/ExportMenu';
import { EmptyState, NeedsProject } from '../../components/common/Feedback';
import { Select } from '../../components/common/Fields';
import { Menu, PageHeader, Panel, SEARCH, SearchInput, Tabs, Toolbar } from '../../components/common/Page';
import { QuickViews } from '../../components/common/QuickViews';
import { StatePill, StatusBadge, Tag } from '../../components/common/Status';
import { useAction, useCan, useModules, useScope, useUrlFilters } from '../../hooks/useApp';
import { downloadStarters } from '../../services/automation/starters';
import { exportTable } from '../../services/importExport';
import { bulkUpdateCases } from '../../services/testCases';
import { automationCandidates, automationStats } from '../../utils/automation';
import { AUTOMATION_STATES, IMPORTANCE } from '../../utils/constants';
import { percent, plural, timeAgo } from '../../utils/format';

const NONE = 'Not decided';
const ICONS = { 'To automate': ListTodo, Automated: Bot, 'Manual only': Hand };

/** items for a menu that changes the automation of these test cases. */
const stateItems = (cases, run, done) => [...AUTOMATION_STATES, ''].map((state) => ({
  label: state || NONE, icon: ICONS[state] || CircleHelp, hidden: cases.every((c) => (c.automation || '') === state),
  onClick: async () => {
    const changed = cases.filter((c) => (c.automation || '') !== state);
    if (await run(() => bulkUpdateCases(changed.map((c) => c.id), { automation: state }), `${changed.length === 1 ? changed[0].id : plural(changed.length, 'test case')} changed to ${state || NONE}`)) done?.();
  },
}));

function AutomationMenu({ testCase: c }) {
  const [run] = useAction();
  const pill = c.automation ? <StatePill>{c.automation}</StatePill> : <span className="whitespace-nowrap text-muted">{NONE}</span>;
  if (!useCan()('cases.edit')) return pill;
  return <Menu items={stateItems([c], run)} button={{ content: pill, ariaLabel: `Change automation of ${c.id}, now ${c.automation || NONE}` }} />;
}

export default function Automation() {
  const { cases, runs, accessible } = useScope();
  const { filters, setFilter, clear } = useUrlFilters(['q', 'state', 'module', 'tab']);
  const modules = Object.keys(useModules());
  const can = useCan();
  const edit = can('cases.edit');
  const navigate = useNavigate();
  const [picked, setPicked] = useState([]);
  const [run, busy] = useAction();
  const stats = automationStats(cases);
  const candidates = useMemo(() => automationCandidates(cases, runs), [cases, runs]);
  // The newest automated result of each test case.
  const latest = useMemo(() => {
    const map = new Map();
    runs.forEach((r) => r.history.filter((h) => h.automated).forEach((h) => { if (!map.has(r.caseId) || h.at > map.get(r.caseId).at) map.set(r.caseId, { ...h, run: r }); }));
    return map;
  }, [runs]);

  const tab = filters.tab === 'candidates' ? 'candidates' : 'cases';
  const words = filters.q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matches = (c) => words.every((x) => `${c.id} ${c.name} ${c.automationRef || ''}`.toLowerCase().includes(x)) && (!filters.module || c.module === filters.module);
  const rows = (tab === 'candidates' ? candidates : cases).filter((c) => matches(c) && (tab === 'candidates' || !filters.state || (c.automation || 'none') === filters.state));
  const selected = rows.filter((c) => picked.includes(c.id));
  const planned = cases.filter((c) => c.automation === 'To automate');
  const starters = (list) => run(() => downloadStarters(list), `Playwright project with ${plural(list.length, 'test')} downloaded`);

  const first = [
    { key: 'id', label: 'ID', className: 'whitespace-nowrap text-muted' },
    { key: 'name', label: 'Test case', className: 'min-w-60', render: (c) => <><Link className="row-link" to={`/cases/${c.id}`}>{c.name}</Link><span className="block text-muted">{c.module}</span></> },
    { key: 'type', label: 'Type' },
    { key: 'priority', label: 'Priority', render: (c) => <Tag>{c.priority}</Tag> },
  ];
  const state = { key: 'automation', label: 'Automation', sort: (c) => (c.automation ? AUTOMATION_STATES.indexOf(c.automation) : 9), render: (c) => <AutomationMenu testCase={c} /> };
  const columns = tab === 'candidates' ? [
    ...first, { key: 'importance', label: 'Importance', sort: (c) => IMPORTANCE.indexOf(c.importance), render: (c) => <Tag>{c.importance}</Tag> },
    { key: 'score', label: 'Why', className: 'min-w-56 text-muted', render: (c) => c.reasons.join(', ') }, state,
  ] : [
    ...first, state,
    { key: 'automationRef', label: 'Automated test', className: 'min-w-44 break-words', render: (c) => c.automationRef || <span className="text-muted">{c.automation === 'Automated' ? 'Found by its ID' : 'None'}</span> },
    { key: 'last', label: 'Last automated result', sort: (c) => latest.get(c.id)?.at || '', render: (c) => { const h = latest.get(c.id); return h ? <Link to={`/execution/${h.run.cycleId}/run/${h.run.id}`} className="flex flex-wrap items-center gap-x-2 gap-y-1"><StatusBadge status={h.status} /><span className="text-muted">{timeAgo(h.at)}</span></Link> : <span className="text-muted">None</span>; } },
  ];
  const doExport = (format) => exportTable({
    format, filename: 'automation', title: 'Test automation', subtitle: `${stats.automated} of ${plural(stats.possible, 'test case')} automated`,
    columns: [['id', 'ID'], ['name', 'Test case'], ['module', 'Module'], ['type', 'Type'], ['priority', 'Priority'], ['state', 'Automation'], ['test', 'Automated test'], ['result', 'Last automated result']].map(([key, label]) => ({ key, label })),
    rows: rows.map((c) => ({ ...c, state: c.automation || NONE, test: c.automationRef || '', result: latest.get(c.id)?.status || '' })),
  });

  if (!cases.length) {
    return (
      <>
        <PageHeader title="Automation" description="Plan which tests to automate, and bring the results of your scripts into TestDeck." />
        <div className="panel">{accessible.length ? <EmptyState icon={Bot} title="No test cases yet" action={edit && <Button variant="primary" to="/cases/new">Create test case</Button>}>Automation starts from the test cases you already have.</EmptyState> : <NeedsProject canCreate={can('projects.manage')} />}</div>
      </>
    );
  }
  return (
    <>
      <PageHeader
        title="Automation" description="Plan which tests to automate, and bring the results of your scripts into TestDeck."
        actions={(
          <>
            {edit && planned.length > 0 && <Button icon={FileCode2} busy={busy} onClick={() => starters(planned)}>Script starters</Button>}
            {can('execution.run') && <Button variant="primary" icon={Upload} to="/automation/import">Import results</Button>}
          </>
        )}
      />
      <QuickViews
        value={filters.state} onChange={(next) => setFilter({ state: next, tab: '' })}
        items={[
          { id: 'Automated', label: 'Automated', icon: Bot, count: stats.automated }, { id: 'To automate', label: 'To automate', icon: ListTodo, count: stats.planned },
          { id: 'Manual only', label: 'Manual only', icon: Hand, count: stats.manual }, { id: 'none', label: NONE, icon: CircleHelp, count: stats.undecided },
        ]}
      />
      <Panel className="mb-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 className="text-base font-bold">Automation coverage</h2><span className="text-base font-bold">{stats.share == null ? 'Nothing to automate' : percent(stats.share)}</span></div>
        <div role="img" aria-label={`${stats.automated} of ${stats.possible} automated`} className="mt-2 h-2 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full bg-brand" style={{ width: `${stats.share || 0}%` }} /></div>
        <p className="mt-2 text-muted">{stats.automated} of {plural(stats.possible, 'test case')} that can be automated. Manual only ones are not counted.</p>
      </Panel>
      <div className="panel overflow-hidden">
        <Tabs className="px-5" value={tab} onChange={(t) => { setPicked([]); setFilter({ tab: t === 'cases' ? '' : t, state: '' }); }} tabs={[{ id: 'cases', label: 'Test cases', count: cases.length }, { id: 'candidates', label: 'Good candidates', count: candidates.length }]} />
        <Toolbar>
          {selected.length > 0 ? (
            <>
              <span className="mr-2 font-semibold">{selected.length} selected</span>
              <Menu button={{ label: 'Set automation', icon: Bot }} items={stateItems(selected, run, () => setPicked([]))} />
              <Button icon={FileDown} busy={busy} onClick={() => starters(selected)}>Script starters</Button>
              <Button variant="ghost" icon={X} onClick={() => setPicked([])}>Clear selection</Button>
            </>
          ) : (
            <>
              <SearchInput value={filters.q} onChange={(q) => setFilter({ q })} placeholder="Search test cases or scripts" className={SEARCH} />
              <Select aria-label="Module" className="!w-auto" value={filters.module} onChange={(module) => setFilter({ module })} options={modules} placeholder="Any module" />
              <span className="ml-auto text-muted">{plural(rows.length, 'test case')}</span>
              <ExportMenu formats={['xlsx', 'csv', 'pdf']} onExport={doExport} disabled={!rows.length} />
            </>
          )}
        </Toolbar>
        <DataTable
          key={tab} caption={tab === 'candidates' ? 'Good candidates for automation' : 'Test cases and their automation'} rows={rows} columns={columns} onRowClick={(c) => navigate(`/cases/${c.id}`)}
          selection={edit ? { selected: selected.map((c) => c.id), onChange: setPicked } : undefined} initialSort={tab === 'candidates' ? null : { key: 'automation' }}
          empty={tab === 'candidates' && !candidates.length
            ? <EmptyState icon={Bot} title="No candidates right now">Test cases appear here when they run often, are important, or are regression, smoke or API tests, and nobody has decided about them yet.</EmptyState>
            : <EmptyState icon={Bot} title="No test cases match" action={<Button onClick={clear}>Clear filters</Button>} />}
        />
      </div>
    </>
  );
}
