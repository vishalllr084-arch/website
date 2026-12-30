import { useMemo, useState } from 'react';
import { CheckCheck, FileX, ListPlus, Pencil, Play, RotateCcw, Trash2, Undo2, UserPlus } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Button } from '../../components/common/Button';
import { DataTable } from '../../components/common/DataTable';
import { ExportMenu } from '../../components/common/ExportMenu';
import { EmptyState } from '../../components/common/Feedback';
import { Select, SelectField } from '../../components/common/Fields';
import { ConfirmDialog, FormModal } from '../../components/common/Overlay';
import { Menu, PageHeader, Panel, SEARCH, SearchInput, Toolbar } from '../../components/common/Page';
import { Person, StatusBadge, Tag } from '../../components/common/Status';
import { StatusOverview } from '../../components/common/StatusSummary';
import { CycleForm } from '../../components/execution/CycleForm';
import { BulkResultMenu, ResultMenu } from '../../components/execution/ResultMenu';
import { CasePicker } from '../../components/testcases/CasePicker';
import { useAction, useCan, useCurrentUser, useLookup, useMembers, useScope, useUrlFilters } from '../../hooks/useApp';
import { addCasesToCycle, assignRuns, deleteCycle, markForRetest, removeRuns, updateCycle } from '../../services/executions';
import { exportTable } from '../../services/importExport';
import { DONE_STATUSES, RESULT_STATUSES, RUN_STATUSES } from '../../utils/constants';
import { formatDate, plural, timeAgo } from '../../utils/format';
import { isOpenDefect, summarize } from '../../utils/metrics';

function AssignModal({ cycle, runIds, onClose, onDone }) {
  const members = useMembers(cycle.projectId);
  const [userId, setUserId] = useState('');
  const [run, busy] = useAction();
  const submit = async () => { if (await run(() => assignRuns(cycle.id, runIds, userId), `${plural(runIds.length, 'test')} assigned`)) onDone(); };
  return (
    <FormModal size="sm" title={`Assign ${plural(runIds.length, 'test')}`} submitLabel="Assign" busy={busy} onClose={onClose} onSubmit={submit}>
      <SelectField label="Tester" value={userId} onChange={setUserId} options={members} placeholder="Unassigned" />
    </FormModal>
  );
}

export default function CycleDetail() {
  const { cycleId } = useParams();
  const scope = useScope({ allProjects: true });
  const cycle = scope.cycles.find((c) => c.id === cycleId);
  const { filters, setFilter, clear } = useUrlFilters(['q', 'status', 'assignee']);
  const lookup = useLookup();
  const can = useCan();
  const me = useCurrentUser();
  const navigate = useNavigate();
  const [picked, setPicked] = useState([]);
  const [dialog, setDialog] = useState(null);
  const [run, busy] = useAction();
  const runs = useMemo(() => {
    const cases = new Map(scope.cases.map((c) => [c.id, c]));
    return scope.runs.filter((r) => r.cycleId === cycleId && cases.has(r.caseId)).map((r) => ({ ...r, testCase: cases.get(r.caseId) }));
  }, [scope, cycleId]);
  if (!cycle) return <EmptyState icon={FileX} title={`${cycleId} was not found`} action={<Button to="/execution">See all test cycles</Button>}>It may have been deleted, or it belongs to a project you cannot open.</EmptyState>;

  const stats = summarize(runs);
  const runIds = new Set(runs.map((r) => r.id));
  const found = scope.defects.filter((d) => runIds.has(d.runId));
  const open = cycle.status !== 'Completed';
  const manage = can('execution.manage') && open;
  const execute = can('execution.run') && open;
  const rows = runs.filter((r) => `${r.caseId} ${r.testCase.name} ${r.testCase.module}`.toLowerCase().includes(filters.q.toLowerCase())
    && (!filters.status || r.status === filters.status) && (!filters.assignee || (filters.assignee === 'none' ? !r.assignedTo : r.assignedTo === filters.assignee)));
  const selected = picked.filter((id) => rows.some((r) => r.id === id));
  const failed = runs.filter((r) => r.status === 'Fail').map((r) => r.id);
  const waiting = runs.filter((r) => !DONE_STATUSES.includes(r.status));
  const next = waiting.find((r) => r.assignedTo === me.id) || waiting[0];
  const runLink = (r) => `/execution/${cycleId}/run/${r.id}`;
  const testers = [...new Set(runs.map((r) => r.assignedTo).filter(Boolean))].map((id) => ({ value: id, label: lookup.userName(id) }));
  const retest = async (ids) => { if (await run(() => markForRetest(cycleId, ids), `${plural(ids.length, 'test')} ready to retest`)) setPicked([]); };
  const setStatus = (status, message) => run(() => updateCycle(cycleId, { status }), message);
  const doExport = (format) => exportTable({
    format, filename: `${cycle.id}-results`, title: cycle.name, subtitle: `${lookup.projectName(cycle.projectId)}, ${cycle.environment}, build ${cycle.build || 'not set'}`,
    columns: [['id', 'Test case'], ['name', 'Name'], ['module', 'Module'], ['priority', 'Priority'], ['tester', 'Assigned to'], ['status', 'Status'], ['comment', 'Comment'], ['date', 'Executed']].map(([key, label]) => ({ key, label })),
    rows: rows.map((r) => ({ id: r.caseId, name: r.testCase.name, module: r.testCase.module, priority: r.testCase.priority, tester: lookup.userName(r.assignedTo), status: r.status, comment: r.comment, date: r.executedAt ? formatDate(r.executedAt) : '' })),
  });
  const columns = [
    { key: 'caseId', label: 'ID', className: 'whitespace-nowrap text-muted' },
    { key: 'name', label: 'Test case', className: 'min-w-60', sort: (r) => r.testCase.name, render: (r) => <><Link to={runLink(r)} className="row-link">{r.testCase.name}</Link><span className="block text-muted">{r.testCase.module}</span></> },
    { key: 'priority', label: 'Priority', sort: (r) => r.testCase.priority, render: (r) => <Tag>{r.testCase.priority}</Tag> },
    { key: 'assignedTo', label: 'Assigned to', sort: (r) => (r.assignedTo ? lookup.userName(r.assignedTo) : ''), render: (r) => <Person user={lookup.user(r.assignedTo)} /> },
    { key: 'status', label: 'Status', sort: (r) => RUN_STATUSES.indexOf(r.status), render: (r) => (execute ? <ResultMenu testCase={r.testCase} run={r} /> : <StatusBadge status={r.status} />) },
    { key: 'executedAt', label: 'Last run', className: 'whitespace-nowrap', render: (r) => (r.executedAt ? timeAgo(r.executedAt) : <span className="text-muted">Never</span>) },
    { key: 'attempts', label: 'Runs', align: 'right', sort: (r) => r.history.filter((h) => RESULT_STATUSES.includes(h.status)).length, render: (r) => r.history.filter((h) => RESULT_STATUSES.includes(h.status)).length },
  ];

  return (
    <>
      <PageHeader
        back={{ to: '/execution', label: 'test execution' }} title={cycle.name} description={cycle.description}
        actions={(
          <>
            {execute && failed.length > 0 && <Button icon={RotateCcw} busy={busy} onClick={() => retest(failed)}>Retest {failed.length} failed</Button>}
            {execute && next && <Button variant="primary" icon={Play} to={runLink(next)}>{stats.executed ? 'Continue testing' : 'Start testing'}</Button>}
            {can('execution.manage') && !open && <Button icon={Undo2} busy={busy} onClick={() => setStatus('In Progress', 'Cycle reopened')}>Reopen cycle</Button>}
            <Menu items={[
              { label: 'Edit cycle', icon: Pencil, hidden: !manage, onClick: () => setDialog('edit') },
              { label: 'Add test cases', icon: ListPlus, hidden: !manage, onClick: () => setDialog('add') },
              { label: 'Complete cycle', icon: CheckCheck, hidden: !manage, onClick: () => (waiting.length ? setDialog('complete') : setStatus('Completed', 'Cycle completed')) },
              { label: 'Delete cycle', icon: Trash2, danger: true, hidden: !can('execution.manage'), onClick: () => setDialog('delete') },
            ]} />
          </>
        )}
      >
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1"><span className="text-muted">{cycle.id}</span><Tag>{cycle.status}</Tag><Link className="link" to={`/projects/${cycle.projectId}`}>{lookup.projectName(cycle.projectId)}</Link><span>{cycle.environment}, build {cycle.build || 'not set'}</span><span className="text-muted">{formatDate(cycle.startDate)}{cycle.endDate && ` to ${formatDate(cycle.endDate)}`}</span>{found.length > 0 && <Link className="link" to={`/defects?cycle=${cycle.id}`}>{plural(found.length, 'defect')} found, {found.filter(isOpenDefect).length} open</Link>}</div>
      </PageHeader>

      <Panel deck className="mb-5" title="Progress" description={`${stats.executed} of ${stats.total} executed`}>
        <StatusOverview summary={stats} statuses={RUN_STATUSES} items={runs.map((r) => ({ id: r.id, status: r.status, label: `${r.caseId} ${r.testCase.name}`, to: runLink(r) }))} empty="Add test cases to start tracking progress." />
      </Panel>

      <div className="panel overflow-hidden">
        <Toolbar>
          {selected.length > 0 ? (
            <>
              <span className="mr-2 font-semibold">{selected.length} selected</span>
              {execute && <BulkResultMenu items={runs.filter((r) => selected.includes(r.id)).map((r) => ({ testCase: r.testCase, run: r, status: r.status }))} onDone={() => setPicked([])} />}
              {manage && <Button icon={UserPlus} onClick={() => setDialog('assign')}>Assign</Button>}
              {execute && <Button icon={RotateCcw} busy={busy} onClick={() => retest(selected)}>Mark for retest</Button>}
              {manage && <Button icon={Trash2} onClick={() => setDialog('remove')}>Remove from cycle</Button>}
            </>
          ) : (
            <>
              <SearchInput value={filters.q} onChange={(q) => setFilter({ q })} placeholder="Search tests" className={SEARCH} />
              <Select aria-label="Status" value={filters.status} onChange={(status) => setFilter({ status })} options={RUN_STATUSES} placeholder="Any status" className="!w-auto" />
              <Select aria-label="Tester" value={filters.assignee} onChange={(assignee) => setFilter({ assignee })} options={[{ value: 'none', label: 'Unassigned' }, ...testers]} placeholder="Any tester" className="!w-auto" />
              <span className="ml-auto" /><ExportMenu formats={['xlsx', 'csv', 'pdf']} onExport={doExport} disabled={!rows.length} />
            </>
          )}
        </Toolbar>
        <DataTable
          caption="Tests in this cycle" rows={rows} columns={columns} onRowClick={(r) => navigate(runLink(r))} selection={manage || execute ? { selected, onChange: setPicked } : undefined}
          empty={runs.length
            ? <EmptyState title="No tests match" action={<Button onClick={clear}>Clear filters</Button>} />
            : <EmptyState title="This cycle has no tests" action={manage && <Button onClick={() => setDialog('add')}>Add test cases</Button>}>Add test cases to start testing.</EmptyState>}
        />
      </div>

      {dialog === 'edit' && <CycleForm cycle={cycle} onClose={() => setDialog(null)} />}
      {dialog === 'assign' && <AssignModal cycle={cycle} runIds={selected} onClose={() => setDialog(null)} onDone={() => { setDialog(null); setPicked([]); }} />}
      {dialog === 'add' && (
        <CasePicker
          title="Add test cases to this cycle" submitLabel="Add test cases" cases={scope.cases.filter((c) => c.projectId === cycle.projectId && !runs.some((r) => r.caseId === c.id))}
          onSubmit={(ids) => addCasesToCycle(cycleId, ids)} message={(n) => `${plural(n, 'test case')} added`} onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'remove' && (
        <ConfirmDialog title={`Remove ${plural(selected.length, 'test')} from this cycle?`} confirmLabel="Remove" busy={busy} onClose={() => setDialog(null)} onConfirm={async () => { if (await run(() => removeRuns(cycleId, selected), `${plural(selected.length, 'test')} removed`)) { setDialog(null); setPicked([]); } }}>
          Results recorded for them in this cycle are deleted. The test cases are kept.
        </ConfirmDialog>
      )}
      {dialog === 'complete' && (
        <ConfirmDialog danger={false} title="Complete this cycle?" confirmLabel="Complete cycle" busy={busy} onClose={() => setDialog(null)} onConfirm={async () => { if (await setStatus('Completed', 'Cycle completed')) setDialog(null); }}>
          {plural(waiting.length, 'test has', 'tests have')} no result yet. No results can be recorded after the cycle is completed, unless it is reopened.
        </ConfirmDialog>
      )}
      {dialog === 'delete' && (
        <ConfirmDialog title={`Delete ${cycle.name}?`} confirmLabel="Delete cycle" busy={busy} onClose={() => setDialog(null)} onConfirm={async () => { if (await run(() => deleteCycle(cycleId), `${cycle.name} deleted`)) navigate('/execution', { replace: true }); }}>
          Every result recorded in this cycle is deleted too. Test cases and defects are kept. It cannot be undone.
        </ConfirmDialog>
      )}
    </>
  );
}
