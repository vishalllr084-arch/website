import { useMemo, useState } from 'react';
import { Bug, Copy, Download, FileStack, FileX, Pencil, Trash2 } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ActivityList } from '../../components/common/ActivityList';
import { Attachments } from '../../components/common/Attachments';
import { Button } from '../../components/common/Button';
import { Comments } from '../../components/common/Comments';
import { EmptyState } from '../../components/common/Feedback';
import { ConfirmDialog } from '../../components/common/Overlay';
import { Details, Menu, PageHeader, Panel, Tabs } from '../../components/common/Page';
import { Person, StatusBadge, Tag } from '../../components/common/Status';
import { DefectForm } from '../../components/defects/DefectForm';
import { DefectStatusMenu } from '../../components/defects/DefectStatus';
import { ExecutionHistory } from '../../components/execution/ExecutionHistory';
import { ResultMenu } from '../../components/execution/ResultMenu';
import { StepResults } from '../../components/execution/StepResults';
import { copySteps } from '../../components/testcases/StepsEditor';
import { VersionHistory } from '../../components/testcases/VersionHistory';
import { useData } from '../../context/dataStore';
import { useAction, useCan, useLookup, useOpenRuns, useScope } from '../../hooks/useApp';
import { defectFromCase } from '../../services/defectDrafts';
import { saveActualResults } from '../../services/executions';
import { exportCase } from '../../services/importExport';
import { saveTemplate } from '../../services/library';
import { deleteCases, duplicateCase } from '../../services/testCases';
import { enhancementLink } from '../../utils/enhancements';
import { formatDateTime } from '../../utils/format';

function StepList({ testCase: c, canRecord }) {
  return (
    <div className="space-y-6">
      <Details items={[['Test scenario', c.scenario], ['Description', c.description], ['Preconditions', c.preconditions], ['Test data', c.testData], ...Object.entries(c.customFields || {})]} />
      <StepResults title="Steps" steps={c.steps} onSave={canRecord ? (actuals) => saveActualResults(c.id, actuals) : undefined} />
      <section>
        <h2 className="mb-2 text-base font-bold">Attachments</h2>
        <Attachments value={c.attachments} />
      </section>
    </div>
  );
}

function LinkedDefects({ defects }) {
  if (!defects.length) return <EmptyState icon={Bug} title="No linked defects">Defects reported from this test case appear here.</EmptyState>;
  return (
    <ul className="divide-y divide-line">
      {defects.map((d) => (
        <li key={d.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5">
          <span className="text-muted">{d.id}</span>
          <Link className="link min-w-0 flex-1" to={`/defects/${d.id}`}>{d.title}</Link>
          <Tag>{d.severity}</Tag><DefectStatusMenu defect={d} />
        </li>
      ))}
    </ul>
  );
}

export default function CaseDetail() {
  const { id } = useParams();
  const { cases, runs, cycles, defects } = useScope({ allProjects: true });
  const c = cases.find((x) => x.id === id);
  const openRun = useOpenRuns({ cycles, runs }).get(id);
  const lookup = useLookup();
  const can = useCan();
  const navigate = useNavigate();
  const [tab, setTab] = useState('steps');
  const [dialog, setDialog] = useState(null);
  const [run, busy] = useAction();
  const commentCount = useData((s) => s.comments).filter((x) => x.entityId === id).length;
  const versionCount = useData((s) => s.versions).filter((x) => x.caseId === id).length;
  const history = useMemo(() => runs.filter((r) => r.caseId === id)
    .flatMap((r) => r.history.map((h) => ({ ...h, run: r, cycle: cycles.find((x) => x.id === r.cycleId) })))
    .sort((a, b) => b.at.localeCompare(a.at)), [runs, cycles, id]);

  if (!c) return <EmptyState icon={FileX} title={`${id} was not found`} action={<Button to="/cases">See all test cases</Button>}>It may have been deleted, or it belongs to a project you cannot open.</EmptyState>;
  const linked = defects.filter((d) => d.caseId === id);

  const duplicate = async () => {
    const copy = await run(() => duplicateCase(id), (x) => `Copied to ${x.id}`);
    if (copy) navigate(`/cases/${copy.id}`);
  };
  const toTemplate = () => run(() => saveTemplate(null, {
    name: c.name, description: c.description,
    data: { type: c.type, importance: c.importance, priority: c.priority, scenario: c.scenario, preconditions: c.preconditions, testData: c.testData, steps: copySteps(c.steps) },
  }), 'Template saved');

  return (
    <>
      <PageHeader
        back={{ to: '/cases', label: 'test cases' }} title={c.name}
        actions={(
          <>
            {can('reports.export') && <Button icon={Download} onClick={() => run(() => exportCase(c), `${id} downloaded`)}>Download</Button>}
            {can('defects.edit') && <Button icon={Bug} onClick={() => setDialog('defect')}>Report defect</Button>}
            {can('cases.edit') && <Button variant="primary" icon={Pencil} to={`/cases/${id}/edit`}>Edit</Button>}
            <Menu items={[
              { label: 'Duplicate', icon: Copy, hidden: !can('cases.edit'), onClick: duplicate },
              { label: 'Save as template', icon: FileStack, hidden: !can('library.manage'), onClick: toTemplate },
              { label: 'Delete', icon: Trash2, danger: true, hidden: !can('cases.delete'), onClick: () => setDialog('delete') },
            ]} />
          </>
        )}
      >
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
          <span className="text-muted">{c.id}</span><ResultMenu testCase={c} run={openRun} status={c.status} /><Tag>{c.importance}</Tag><span>{c.priority}</span><span>{c.type}</span>
        </div>
      </PageHeader>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="panel min-w-0">
          <Tabs className="px-5" value={tab} onChange={setTab} tabs={[
            { id: 'steps', label: 'Details' }, { id: 'history', label: 'Execution history', count: history.length }, { id: 'defects', label: 'Defects', count: linked.length },
            { id: 'comments', label: 'Comments', count: commentCount }, { id: 'versions', label: 'Versions', count: versionCount + 1 }, { id: 'activity', label: 'Activity' },
          ]} />
          <div className="p-5">
            {tab === 'steps' && <StepList testCase={c} canRecord={can('execution.run')} />}
            {tab === 'history' && <ExecutionHistory history={history} userName={lookup.userName} empty={<EmptyState title="Not executed yet" action={<Button to="/execution">Go to test execution</Button>}>Select the status at the top of this page to record a result, or run this test case in a test cycle.</EmptyState>} />}
            {tab === 'defects' && <LinkedDefects defects={linked} />}
            {tab === 'comments' && <Comments entity="testCase" entityId={id} />}
            {tab === 'versions' && <VersionHistory testCase={c} />}
            {tab === 'activity' && <ActivityList entityId={id} limit={50} />}
          </div>
        </div>
        <Panel title="Properties">
          <Details className="grid-cols-2 xl:grid-cols-1" items={[
            ['Project', <Link key="p" className="link" to={`/projects/${c.projectId}`}>{lookup.projectName(c.projectId)}</Link>],
            ['Test suite', c.suiteId && <Link key="s" className="link" to={`/suites/${c.suiteId}`}>{lookup.suiteName(c.suiteId)}</Link>],
            ['Enhancement', c.enhancement && <Link key="e" className="link" to={enhancementLink(c.enhancement)}>{c.enhancement}</Link>],
            ['Module', c.subModule ? `${c.module}, ${c.subModule}` : c.module], ['Environment', c.environment],
            ['Automation', c.automation && <span key="o"><Tag>{c.automation}</Tag>{c.automationRef && <span className="block text-muted">{c.automationRef}</span>}</span>],
            ['Assigned to', <Person key="a" user={lookup.user(c.assignedTo)} />], ['Created by', <Person key="c" user={lookup.user(c.createdBy)} />],
            ['Created', formatDateTime(c.createdAt)], ['Updated', formatDateTime(c.updatedAt)],
            ...(c.generated ? [['Written with AI', `${c.generated.model}, reviewed before saving`]] : []),
          ]} />
        </Panel>
      </div>
      {dialog === 'defect' && <DefectForm draft={defectFromCase(c)} onClose={() => setDialog(null)} />}
      {dialog === 'delete' && (
        <ConfirmDialog title={`Delete ${id}?`} confirmLabel="Delete" busy={busy} onClose={() => setDialog(null)} onConfirm={async () => { if (await run(() => deleteCases([id]), `${id} deleted`)) navigate('/cases', { replace: true }); }}>
          This also deletes execution history, versions and comments. Linked defects are kept. It cannot be undone.
        </ConfirmDialog>
      )}
    </>
  );
}
