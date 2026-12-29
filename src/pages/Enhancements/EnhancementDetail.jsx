import { useMemo, useState } from 'react';
import { FolderInput, ListChecks, Pencil, Play, Plus, Sparkles, Unlink, Upload } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { Button, IconButton } from '../../components/common/Button';
import { DataTable } from '../../components/common/DataTable';
import { ExportMenu } from '../../components/common/ExportMenu';
import { EmptyState } from '../../components/common/Feedback';
import { Menu, PageHeader, Panel, Toolbar } from '../../components/common/Page';
import { Person, Tag } from '../../components/common/Status';
import { StatusOverview } from '../../components/common/StatusSummary';
import { CycleForm } from '../../components/execution/CycleForm';
import { BulkResultMenu, ResultMenu } from '../../components/execution/ResultMenu';
import { CasePicker } from '../../components/testcases/CasePicker';
import { EnhancementNameModal } from '../../components/testcases/EnhancementNameModal';
import { useData } from '../../context/dataStore';
import { useAction, useCan, useCurrentUser, useLookup, useOpenRuns, useScope } from '../../hooks/useApp';
import { exportEnhancementReport } from '../../services/enhancementReport';
import { exportCases } from '../../services/importExport';
import { bulkUpdateCases } from '../../services/testCases';
import { CASE_STATUSES, DONE_STATUSES, IMPORTANCE } from '../../utils/constants';
import { enhancementKey, enhancementLink, enhancementNames, enhancementState } from '../../utils/enhancements';
import { plural } from '../../utils/format';
import { isOpenDefect, summarize } from '../../utils/metrics';

export default function EnhancementDetail({ name }) {
  const scope = useScope();
  const lookup = useLookup();
  const can = useCan();
  const navigate = useNavigate();
  const [dialog, setDialog] = useState(null); // 'assign' | 'rename' | { run: test cases }
  const [picked, setPicked] = useState([]);
  const [run, busy] = useAction();
  const me = useCurrentUser();
  const key = enhancementKey(name);
  const cases = useMemo(() => scope.cases.filter((c) => enhancementKey(c.enhancement) === key), [scope.cases, key]);
  const others = scope.cases.filter((c) => enhancementKey(c.enhancement) !== key);

  const edit = can('cases.edit');
  const importLink = `/import?enhancement=${encodeURIComponent(name)}`;
  const stats = summarize(cases);
  const ids = new Set(cases.map((c) => c.id));
  const openDefects = scope.defects.filter((d) => ids.has(d.caseId) && isOpenDefect(d)).length;
  const selected = picked.filter((id) => ids.has(id));

  // Testing goes on where it stopped, in the newest open cycle. Direct results are not a planned run to go on with.
  const manage = can('execution.manage');
  const execute = can('execution.run');
  const runs = useOpenRuns(scope);
  const direct = new Set(scope.cycles.filter((c) => c.direct).map((c) => c.id));
  const waiting = execute ? cases.map((c) => runs.get(c.id)).filter((r) => r && !direct.has(r.cycleId) && !DONE_STATUSES.includes(r.status)) : [];
  const next = waiting.find((r) => r.assignedTo === me.id) || waiting.find((r) => !r.assignedTo) || waiting[0];
  const runLink = (r) => `/execution/${r.cycleId}/run/${r.id}`;
  const started = (cycle) => {
    const first = execute && useData.getState().runs.find((r) => r.cycleId === cycle.id && (!r.assignedTo || r.assignedTo === me.id));
    navigate(first ? runLink(first) : `/execution/${cycle.id}`); // every test is for someone else: show the cycle
  };
  const takeOut = async () => { if (await run(() => bulkUpdateCases(selected, { enhancement: '' }), `${plural(selected.length, 'test case')} removed from the enhancement`)) setPicked([]); };
  const columns = [
    { key: 'id', label: 'ID', className: 'whitespace-nowrap text-muted' },
    { key: 'name', label: 'Test case', className: 'min-w-64', render: (c) => <Link className="row-link" to={`/cases/${c.id}`}>{c.name}</Link> },
    { key: 'module', label: 'Module', className: 'whitespace-nowrap' },
    { key: 'importance', label: 'Importance', sort: (c) => IMPORTANCE.indexOf(c.importance), render: (c) => <Tag>{c.importance}</Tag> },
    { key: 'assignedTo', label: 'Assigned to', sort: (c) => (c.assignedTo ? lookup.userName(c.assignedTo) : ''), render: (c) => <Person user={lookup.user(c.assignedTo)} /> },
    { key: 'status', label: 'Status', sort: (c) => CASE_STATUSES.indexOf(c.status), render: (c) => <ResultMenu testCase={c} run={runs.get(c.id)} status={c.status} /> },
    ...(execute && cases.some((c) => runs.has(c.id)) ? [{ key: 'run', label: 'Run', sort: false, align: 'right', render: (c) => runs.has(c.id) && <IconButton icon={Play} label={`Run ${c.id}`} onClick={() => navigate(runLink(runs.get(c.id)))} /> }] : []),
  ];
  return (
    <>
      <PageHeader
        back={{ to: '/enhancements', label: 'enhancements' }} title={name}
        actions={(
          <>
            {cases.length > 0 && <ExportMenu formats={['report', 'xlsx', 'csv', 'folders']} onExport={(format) => (format === 'report' ? exportEnhancementReport({ name, cases, runs: scope.runs, defects: scope.defects, ...lookup }) : exportCases(cases, { format, filename: name }))} />}
            {edit && <Button icon={FolderInput} onClick={() => setDialog('assign')}>Assign test cases</Button>}
            {edit && <Button variant={cases.length ? 'secondary' : 'primary'} icon={Plus} to={`/cases/new?enhancement=${encodeURIComponent(name)}`}>Create test case</Button>}
            {next ? <Button variant="primary" icon={Play} to={runLink(next)}>Continue testing</Button>
              : manage && cases.length > 0 && <Button variant="primary" icon={Play} onClick={() => setDialog({ run: cases })}>Run tests</Button>}
            <Menu items={[
              { label: 'Start a new test cycle', icon: Play, hidden: !manage || !next, onClick: () => setDialog({ run: cases }) },
              { label: 'Import test cases', icon: Upload, hidden: !edit, onClick: () => navigate(importLink) },
              { label: 'Generate test cases with AI', icon: Sparkles, hidden: !edit, onClick: () => navigate(`/generate?enhancement=${encodeURIComponent(name)}`) },
              { label: 'Rename', icon: Pencil, hidden: !edit || !cases.length, onClick: () => setDialog('rename') },
            ]} />
          </>
        )}
      >
        {cases.length > 0 && <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1"><Tag>{enhancementState(stats)}</Tag><span className="text-muted">{plural(cases.length, 'test case')}</span><span className="text-muted">{plural(openDefects, 'open defect')}</span></div>}
      </PageHeader>
      {cases.length > 0 && (
        <Panel deck className="mb-5" title="Progress" description={`${stats.executed} of ${stats.total} executed`}>
          <StatusOverview summary={stats} statuses={CASE_STATUSES} items={cases.map((c) => ({ id: c.id, status: c.status, label: `${c.id} ${c.name}`, to: `/cases/${c.id}` }))} />
        </Panel>
      )}
      <div className="panel overflow-hidden">
        {selected.length > 0 && <Toolbar><span className="mr-2 font-semibold">{selected.length} selected</span><BulkResultMenu items={cases.filter((c) => selected.includes(c.id)).map((c) => ({ testCase: c, run: runs.get(c.id), status: c.status }))} onDone={() => setPicked([])} />{manage && <Button icon={Play} onClick={() => setDialog({ run: cases.filter((c) => selected.includes(c.id)) })}>Run selected</Button>}{edit && <Button icon={Unlink} busy={busy} onClick={takeOut}>Remove from enhancement</Button>}</Toolbar>}
        <DataTable
          caption="Test cases in this enhancement" rows={cases} columns={columns} onRowClick={(c) => navigate(`/cases/${c.id}`)} selection={edit || manage || execute ? { selected, onChange: setPicked } : undefined}
          empty={(
            <EmptyState icon={ListChecks} title="No test cases yet" action={edit && <div className="flex flex-wrap justify-center gap-2">{others.length > 0 && <Button variant="primary" onClick={() => setDialog('assign')}>Assign test cases</Button>}<Button icon={Upload} to={importLink}>Import test cases</Button></div>}>
              An enhancement is kept once it has at least one test case.
            </EmptyState>
          )}
        />
      </div>
      {dialog?.run && <CycleForm from={{ name, cases: dialog.run }} onClose={() => setDialog(null)} onSaved={started} />}
      {dialog === 'assign' && (
        <CasePicker
          title={`Assign test cases to ${name}`} cases={others} submitLabel="Assign test cases" note={(c) => (c.enhancement ? `In ${c.enhancement}` : c.module)}
          onSubmit={(list) => bulkUpdateCases(list, { enhancement: name })} message={(n) => `${plural(n, 'test case')} assigned`} onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'rename' && (
        <EnhancementNameModal
          enhancement={{ name, cases }} names={enhancementNames(scope.cases)} onClose={() => setDialog(null)}
          onDone={(next) => { setDialog(null); navigate(enhancementLink(next), { replace: true }); }}
        />
      )}
    </>
  );
}
