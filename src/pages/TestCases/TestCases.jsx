import { useMemo, useState } from 'react';
import { Copy, Download, Eye, ListChecks, Pencil, Plus, SlidersHorizontal, Sparkles, Trash2, Upload, X } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Button, IconButton } from '../../components/common/Button';
import { DataTable } from '../../components/common/DataTable';
import { ExportMenu } from '../../components/common/ExportMenu';
import { EmptyState, NeedsProject } from '../../components/common/Feedback';
import { Select } from '../../components/common/Fields';
import { ConfirmDialog } from '../../components/common/Overlay';
import { Menu, PageHeader, SEARCH, SearchInput, Tabs, Toolbar } from '../../components/common/Page';
import { SavedViews } from '../../components/common/SavedViews';
import { Person, Tag } from '../../components/common/Status';
import { BulkResultMenu, ResultMenu } from '../../components/execution/ResultMenu';
import { ImportHistory, useImports } from '../../components/import/ImportHistory';
import { BulkUpdateModal } from '../../components/testcases/BulkUpdateModal';
import { CASE_FILTERS, CaseFilterChips, CaseFilterDrawer, filterCases } from '../../components/testcases/CaseFilters';
import { LibraryList } from '../../components/testcases/Library';
import { useData } from '../../context/dataStore';
import { useAction, useCan, useLookup, useOpenRuns, useScope, useUrlFilters } from '../../hooks/useApp';
import { exportCase, exportCases } from '../../services/importExport';
import { deleteCases, duplicateCase } from '../../services/testCases';
import { CASE_STATUSES, IMPORTANCE } from '../../utils/constants';
import { enhancementLink } from '../../utils/enhancements';
import { plural } from '../../utils/format';

const EXPORT_FORMATS = ['xlsx', 'csv', 'folders'];

function CasesTable() {
  const scope = useScope();
  const { cases, accessible } = scope;
  const openRuns = useOpenRuns(scope);
  const { filters, setFilter, clear, activeCount } = useUrlFilters(CASE_FILTERS);
  const lookup = useLookup();
  const can = useCan();
  const navigate = useNavigate();
  const [picked, setPicked] = useState([]);
  const [dialog, setDialog] = useState(null); // 'filters' | 'bulk' | { remove: ids }
  const [run, busy] = useAction();

  const rows = useMemo(() => filterCases(cases, filters), [cases, filters]);
  // Only what matches the filters can be acted on: hidden or deleted rows drop out of the selection.
  const selected = useMemo(() => {
    const ids = new Set(rows.map((r) => r.id));
    return picked.filter((id) => ids.has(id));
  }, [rows, picked]);
  const selectedCases = rows.filter((r) => selected.includes(r.id));

  const columns = [
    { key: 'id', label: 'ID', className: 'whitespace-nowrap text-muted' },
    { key: 'name', label: 'Test case', className: 'min-w-60', render: (r) => <><Link className="font-semibold hover:text-brand hover:underline" to={`/cases/${r.id}`}>{r.name}</Link>{r.enhancement && <Link className="block w-fit text-muted hover:text-brand hover:underline" to={enhancementLink(r.enhancement)}>{r.enhancement}</Link>}</> },
    { key: 'module', label: 'Module', className: 'whitespace-nowrap' },
    { key: 'importance', label: 'Importance', sort: (r) => IMPORTANCE.indexOf(r.importance), render: (r) => <Tag>{r.importance}</Tag> },
    { key: 'priority', label: 'Priority', render: (r) => <Tag>{r.priority}</Tag> },
    { key: 'assignedTo', label: 'Assigned to', sort: (r) => (r.assignedTo ? lookup.userName(r.assignedTo) : ''), render: (r) => <Person user={lookup.user(r.assignedTo)} /> },
    { key: 'status', label: 'Status', sort: (r) => CASE_STATUSES.indexOf(r.status), render: (r) => <ResultMenu testCase={r} run={openRuns.get(r.id)} status={r.status} /> },
    {
      key: 'actions', label: <span className="sr-only">Actions</span>, sort: false, align: 'right', className: 'whitespace-nowrap', pin: 'end',
      render: (r) => (
        <>
          {can('reports.export') && <IconButton icon={Download} label={`Download ${r.id}`} onClick={() => run(() => exportCase(r), `${r.id} downloaded`)} />}
          <Menu
            label={`Actions for ${r.id}`}
            items={[
              { label: 'View', icon: Eye, onClick: () => navigate(`/cases/${r.id}`) },
              { label: 'Edit', icon: Pencil, hidden: !can('cases.edit'), onClick: () => navigate(`/cases/${r.id}/edit`) },
              { label: 'Duplicate', icon: Copy, hidden: !can('cases.edit'), onClick: () => run(() => duplicateCase(r.id), (c) => `Copied to ${c.id}`) },
              { label: 'Delete', icon: Trash2, danger: true, hidden: !can('cases.delete'), onClick: () => setDialog({ remove: [r.id] }) },
            ]}
          />
        </>
      ),
    },
  ];
  const doExport = (list) => (format) => exportCases(list, { format });
  const filtered = activeCount > 0 || filters.q;

  return (
    <>
      <Toolbar>
        {selected.length > 0 ? (
          <>
            <span className="mr-2 font-semibold">{selected.length} selected</span>
            <BulkResultMenu items={selectedCases.map((c) => ({ testCase: c, run: openRuns.get(c.id), status: c.status }))} onDone={() => setPicked([])} />
            {can('cases.edit') && <Button icon={Pencil} onClick={() => setDialog('bulk')}>Bulk update</Button>}
            {can('cases.delete') && <Button icon={Trash2} onClick={() => setDialog({ remove: selected })}>Delete</Button>}
            <ExportMenu formats={EXPORT_FORMATS} onExport={doExport(selectedCases)} />
            <Button variant="ghost" icon={X} onClick={() => setPicked([])}>Clear selection</Button>
          </>
        ) : (
          <>
            <SearchInput value={filters.q} onChange={(q) => setFilter({ q })} placeholder="Search test cases" className={SEARCH} />
            <Select aria-label="Status" value={filters.status} onChange={(status) => setFilter({ status })} options={CASE_STATUSES} placeholder="Any status" className="!w-auto" />
            <Button icon={SlidersHorizontal} onClick={() => setDialog('filters')}>Filters{activeCount > 0 && ` (${activeCount})`}</Button>
            <SavedViews page="cases" keys={CASE_FILTERS} filters={filters} setFilter={setFilter} />
            <span className="ml-auto text-muted">{plural(rows.length, 'test case')}</span>
            <ExportMenu formats={EXPORT_FORMATS} onExport={doExport(rows)} disabled={!rows.length} />
          </>
        )}
      </Toolbar>
      <div>
        <CaseFilterChips filters={filters} setFilter={setFilter} clear={clear} />
        <DataTable
          caption="Test cases" rows={rows} columns={columns} onRowClick={(r) => navigate(`/cases/${r.id}`)}
          selection={{ selected, onChange: setPicked }} initialSort={{ key: 'id', desc: true }}
          empty={filtered
            ? <EmptyState icon={ListChecks} title="No test cases match" action={<Button onClick={clear}>Clear filters</Button>}>Change or clear the filters to see more.</EmptyState>
            : !accessible.length ? <NeedsProject canCreate={can('projects.manage')} /> : <EmptyState icon={ListChecks} title="No test cases yet" action={can('cases.edit') && <div className="flex flex-wrap justify-center gap-2"><Button icon={Upload} to="/import">Import test cases</Button><Button variant="primary" to="/cases/new">Create test case</Button></div>}>Write the first one, or import a file you already have.</EmptyState>}
        />
      </div>
      {dialog === 'filters' && <CaseFilterDrawer {...{ filters, setFilter, clear }} count={rows.length} onClose={() => setDialog(null)} />}
      {dialog === 'bulk' && <BulkUpdateModal cases={selectedCases} onClose={() => setDialog(null)} onDone={() => { setDialog(null); setPicked([]); }} />}
      {dialog?.remove && (
        <ConfirmDialog
          title={`Delete ${dialog.remove.length === 1 ? dialog.remove[0] : plural(dialog.remove.length, 'test case')}?`} confirmLabel="Delete" busy={busy} onClose={() => setDialog(null)}
          onConfirm={async () => { if (await run(() => deleteCases(dialog.remove), `${plural(dialog.remove.length, 'test case')} deleted`)) setDialog(null); }}
        >
          This also deletes execution history, versions and comments. Linked defects are kept. It cannot be undone.
        </ConfirmDialog>
      )}
    </>
  );
}

export default function TestCases() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') || 'cases';
  const { cases, accessible } = useScope();
  const templates = useData((s) => s.templates.length);
  const shared = useData((s) => s.sharedSteps.length);
  const imports = useImports();
  const can = useCan();
  return (
    <>
      <PageHeader
        title="Test cases" description="Write, import and organize the tests your team runs."
        actions={can('cases.edit') && (
          <>
            <Button icon={Upload} to="/import">Import test cases</Button>
            {accessible.length > 0 && <Button icon={Sparkles} to="/generate">Generate with AI</Button>}
            {accessible.length > 0 && <Button variant="primary" icon={Plus} to="/cases/new">Create test case</Button>}
          </>
        )}
      />
      <div className="panel overflow-hidden">
        <Tabs
          className="px-5" value={tab} onChange={(t) => setParams(t === 'cases' ? {} : { tab: t })}
          tabs={[{ id: 'cases', label: 'Test cases', count: cases.length }, { id: 'templates', label: 'Templates', count: templates }, { id: 'steps', label: 'Shared steps', count: shared }, { id: 'imports', label: 'Import history', count: imports.length }]}
        />
        {tab === 'cases' && <CasesTable />}
        {tab === 'templates' && <LibraryList kind="template" />}
        {tab === 'steps' && <LibraryList kind="sharedSteps" />}
        {tab === 'imports' && <ImportHistory />}
      </div>
    </>
  );
}
