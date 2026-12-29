import { useMemo, useState } from 'react';
import { Bug, Pencil, Play, Trash2 } from 'lucide-react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Attachments } from '../../components/common/Attachments';
import { Button } from '../../components/common/Button';
import { Comments } from '../../components/common/Comments';
import { EmptyState } from '../../components/common/Feedback';
import { ConfirmDialog } from '../../components/common/Overlay';
import { Details, Menu, PageHeader, Panel, Tabs } from '../../components/common/Page';
import { Person, StatusBadge, Tag } from '../../components/common/Status';
import { DefectActivity } from '../../components/defects/DefectActivity';
import { DefectForm } from '../../components/defects/DefectForm';
import { DefectAssignMenu, DefectStatusMenu, useDefectMove } from '../../components/defects/DefectStatus';
import { DueDate } from '../../components/defects/DueDate';
import { ExecutionHistory } from '../../components/execution/ExecutionHistory';
import { useData } from '../../context/dataStore';
import { useAction, useCan, useLookup, useOpenRuns, useScope } from '../../hooks/useApp';
import { deleteDefect } from '../../services/defects';
import { ageInDays, latestResults, retestResult } from '../../utils/defects';
import { formatDateTime, plural, timeAgo } from '../../utils/format';
import { isOpenDefect } from '../../utils/metrics';

/** After the linked test ran again: says how it went, and offers the matching next step. */
function RetestResult({ defect: d, result, editable }) {
  const { start, busy, dialog } = useDefectMove();
  const passed = result.status === 'Pass';
  return (
    <div role="status" className={`mb-4 flex flex-wrap items-center gap-3 rounded-xl border px-5 py-3 ${passed ? '!border-pass/40 bg-pass/8' : '!border-fail/40 bg-fail/8'}`}>
      <StatusBadge status={result.status} />
      <p className="min-w-0 flex-1">{d.caseId} {passed ? 'passed' : 'failed again'} after the fix, {timeAgo(result.at)}. <Link className="link" to={`/execution/${result.cycleId}/run/${result.run.id}`}>See the test run</Link></p>
      {editable && <Button variant="primary" busy={busy} onClick={() => start([d], passed ? 'Closed' : 'Reopened')}>{passed ? 'Close defect' : 'Reopen defect'}</Button>}
      {dialog}
    </div>
  );
}

function DefectPage({ defect: d, back }) {
  const lookup = useLookup();
  const { cases, runs, cycles, defects } = useScope({ allProjects: true });
  const can = useCan();
  const navigate = useNavigate();
  const [tab, setTab] = useState('details');
  const [dialog, setDialog] = useState(null);
  const [run, busy] = useAction();
  const comments = useData((s) => s.comments).filter((c) => c.entityId === d.id).length;
  const testCase = cases.find((c) => c.id === d.caseId);
  const testRun = runs.find((r) => r.id === d.runId);
  const openRun = useOpenRuns({ cycles, runs }).get(d.caseId);
  const result = useMemo(() => retestResult(d, latestResults(runs.filter((r) => r.caseId === d.caseId))), [d, runs]);
  const results = useMemo(() => runs.filter((r) => d.caseId && r.caseId === d.caseId)
    .flatMap((r) => r.history.map((h) => ({ ...h, run: r, cycle: cycles.find((c) => c.id === r.cycleId) }))).sort((a, b) => b.at.localeCompare(a.at)), [runs, cycles, d.caseId]);
  const edit = can('defects.edit');
  const original = defects.find((x) => x.id === d.duplicateOf);
  const copies = defects.filter((x) => x.duplicateOf === d.id);
  const defectLink = (x) => <Link className="link" to={`/defects/${x.id}`}>{x.id}</Link>;
  const facts = [
    ['Type', d.type], ['Due date', d.dueDate && <DueDate key="d" defect={d} />],
    ['Project', <Link key="p" className="link" to={`/projects/${d.projectId}`}>{lookup.projectName(d.projectId)}</Link>], ['Module', d.module], ['Environment', d.environment], ['Found in build', d.foundIn],
    ...(d.fixedIn || d.rootCause ? [['Fixed in build', d.fixedIn], ['Root cause', d.rootCause]] : []),
    ['Reported by', <Person key="r" user={lookup.user(d.reportedBy)} />], ['Reported', formatDateTime(d.createdAt)], ['Updated', formatDateTime(d.updatedAt)],
    d.closedAt ? ['Closed', formatDateTime(d.closedAt)] : ['Age', plural(ageInDays(d), 'day')],
  ];
  return (
    <>
      <PageHeader
        back={{ to: back, label: 'defects' }} title={d.title}
        actions={(
          <>
            {isOpenDefect(d) && can('execution.run') && openRun && <Button icon={Play} to={`/execution/${openRun.cycleId}/run/${openRun.id}`}>Run {d.caseId}</Button>}
            {edit && <Button variant="primary" icon={Pencil} onClick={() => setDialog('edit')}>Edit</Button>}
            <Menu items={[{ label: 'Delete', icon: Trash2, danger: true, hidden: !can('defects.delete'), onClick: () => setDialog('delete') }]} />
          </>
        )}
      >
        <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-2">
          <span className="text-muted">{d.id}</span><DefectStatusMenu defect={d} /><Tag>{d.severity}</Tag><span>{d.priority}</span>
          <span className="flex items-center gap-2"><span className="text-muted">Assigned to</span><DefectAssignMenu defect={d} /></span>
        </div>
      </PageHeader>
      {result && <RetestResult defect={d} result={result} editable={edit} />}
      {d.status === 'Rejected' && d.rejectReason && <p className="panel mb-4 px-5 py-3">Rejected: {d.rejectReason}{original ? <> of {defectLink(original)} {original.title}</> : ''}. {d.history.at(-1).note}</p>}
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="panel min-w-0">
          <Tabs className="px-5" value={tab} onChange={setTab} tabs={[{ id: 'details', label: 'Details' }, { id: 'tests', label: 'Test results', count: results.length }, { id: 'comments', label: 'Comments', count: comments }, { id: 'activity', label: 'Activity', count: d.history.length + (d.changes?.length || 0) }]} />
          <div className="p-5">
            {tab === 'details' && (
              <div className="space-y-6">
                <Details className="grid-cols-1" items={[['Description', d.description], ['Steps to reproduce', d.stepsToReproduce]]} />
                <Details items={[['Expected result', d.expected], ['Actual result', d.actual]]} />
                <Details className="grid-cols-1" items={[
                  ['Related test case', testCase && <span key="c" className="flex flex-wrap items-center gap-x-2 gap-y-1"><Link className="link whitespace-nowrap" to={`/cases/${testCase.id}`}>{testCase.id}</Link>{testCase.name}<StatusBadge status={testCase.status} />{testRun && <Link className="link" to={`/execution/${testRun.cycleId}/run/${testRun.id}`}>Run it was found in</Link>}</span>],
                  ...(copies.length ? [['Duplicates', <ul key="d">{copies.map((x) => <li key={x.id}>{defectLink(x)} {x.title}</li>)}</ul>]] : []),
                ]} />
                <section><h2 className="mb-2 text-base font-bold">Attachments</h2><Attachments value={d.attachments} /></section>
              </div>
            )}
            {tab === 'tests' && <ExecutionHistory history={results} userName={lookup.userName} empty={<p className="text-muted">{testCase ? `${testCase.id} has no results yet.` : 'This defect is not linked to a test case. Edit it to choose one.'}</p>} />}
            {tab === 'comments' && <Comments entity="defect" entityId={d.id} />}
            {tab === 'activity' && <DefectActivity defect={d} />}
          </div>
        </div>
        <Panel title="Properties"><Details className="grid-cols-2 xl:grid-cols-1" items={facts} /></Panel>
      </div>
      {dialog === 'edit' && <DefectForm defect={d} onClose={() => setDialog(null)} />}
      {dialog === 'delete' && (
        <ConfirmDialog title={`Delete ${d.id}?`} confirmLabel="Delete defect" busy={busy} onClose={() => setDialog(null)} onConfirm={async () => { if (await run(() => deleteDefect(d.id), `${d.id} deleted`)) navigate(back, { replace: true }); }}>
          Its comments and attachments are deleted too. It cannot be undone. To keep a record, move it to Rejected instead.
        </ConfirmDialog>
      )}
    </>
  );
}

export default function DefectDetail() {
  const { id } = useParams();
  const { state } = useLocation();
  const defect = useScope({ allProjects: true }).defects.find((d) => d.id === id);
  // The list as it was left, with its filters.
  const back = { pathname: '/defects', search: state?.from || '' };
  if (!defect) return <EmptyState icon={Bug} title={`${id} was not found`} action={<Button to="/defects">See all defects</Button>}>It may have been deleted, or it belongs to a project you cannot open.</EmptyState>;
  return <DefectPage key={id} defect={defect} back={back} />;
}
