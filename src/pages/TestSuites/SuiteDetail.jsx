import { useMemo, useState } from 'react';
import { FileX, FolderInput, ListChecks, Pencil, Plus, Trash2, Unlink } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Button } from '../../components/common/Button';
import { DataTable } from '../../components/common/DataTable';
import { EmptyState } from '../../components/common/Feedback';
import { Menu, PageHeader, Panel, Toolbar } from '../../components/common/Page';
import { Person, Tag } from '../../components/common/Status';
import { StatusOverview } from '../../components/common/StatusSummary';
import { BulkResultMenu, ResultMenu } from '../../components/execution/ResultMenu';
import { AssignToSuite, DeleteSuite, SuiteForm } from '../../components/testsuites/SuiteForm';
import { useAction, useCan, useLookup, useOpenRuns, useScope } from '../../hooks/useApp';
import { assignCasesToSuite } from '../../services/suites';
import { CASE_STATUSES } from '../../utils/constants';
import { enhancementLink } from '../../utils/enhancements';
import { plural } from '../../utils/format';
import { summarize } from '../../utils/metrics';

export default function SuiteDetail() {
  const { id } = useParams();
  const scope = useScope({ allProjects: true });
  const suite = scope.suites.find((s) => s.id === id);
  const openRuns = useOpenRuns(scope);
  const lookup = useLookup();
  const can = useCan();
  const navigate = useNavigate();
  const [dialog, setDialog] = useState(null);
  const [picked, setPicked] = useState([]);
  const [run, busy] = useAction();
  const cases = useMemo(() => scope.cases.filter((c) => c.suiteId === id), [scope.cases, id]);
  if (!suite) return <EmptyState icon={FileX} title={`${id} was not found`} action={<Button to="/suites">See all test suites</Button>}>It may have been deleted, or it belongs to a project you cannot open.</EmptyState>;

  const manage = can('suites.manage');
  const stats = summarize(cases);
  const selected = picked.filter((x) => cases.some((c) => c.id === x));
  const others = scope.cases.filter((c) => c.projectId === suite.projectId && c.suiteId !== id);
  const takeOut = async () => { if (await run(() => assignCasesToSuite(null, selected), `${plural(selected.length, 'test case')} removed from the suite`)) setPicked([]); };
  const columns = [
    { key: 'id', label: 'ID', className: 'whitespace-nowrap text-muted' },
    { key: 'name', label: 'Test case', className: 'min-w-64', render: (c) => <Link className="row-link" to={`/cases/${c.id}`}>{c.name}</Link> },
    { key: 'enhancement', label: 'Enhancement', className: 'min-w-40', render: (c) => (c.enhancement ? <Link className="link" to={enhancementLink(c.enhancement)}>{c.enhancement}</Link> : <span className="text-muted">None</span>) },
    { key: 'importance', label: 'Importance', render: (c) => <Tag>{c.importance}</Tag> },
    { key: 'priority', label: 'Priority', render: (c) => <Tag>{c.priority}</Tag> },
    { key: 'assignedTo', label: 'Assigned to', sort: (c) => lookup.userName(c.assignedTo), render: (c) => <Person user={lookup.user(c.assignedTo)} /> },
    { key: 'status', label: 'Status', render: (c) => <ResultMenu testCase={c} run={openRuns.get(c.id)} status={c.status} /> },
  ];
  return (
    <>
      <PageHeader
        back={{ to: '/suites', label: 'test suites' }} title={suite.name} description={suite.description}
        actions={(
          <>
            {manage && <Button icon={FolderInput} onClick={() => setDialog('assign')}>Assign test cases</Button>}
            {can('cases.edit') && <Button variant="primary" icon={Plus} to={`/cases/new?suite=${id}`}>Create test case</Button>}
            <Menu items={[{ label: 'Edit suite', icon: Pencil, hidden: !manage, onClick: () => setDialog('edit') }, { label: 'Delete suite', icon: Trash2, danger: true, hidden: !manage, onClick: () => setDialog('delete') }]} />
          </>
        )}
      >
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-muted"><span>{suite.id}</span><span>{suite.module}</span><Link className="link" to={`/projects/${suite.projectId}`}>{lookup.projectName(suite.projectId)}</Link><span>Owner: {suite.ownerId ? lookup.userName(suite.ownerId) : 'none'}</span></div>
      </PageHeader>
      {cases.length > 0 && (
        <Panel deck className="mb-5" title="Progress" description={`${stats.executed} of ${stats.total} executed`}>
          <StatusOverview summary={stats} statuses={CASE_STATUSES} items={cases.map((c) => ({ id: c.id, status: c.status, label: `${c.id} ${c.name}`, to: `/cases/${c.id}` }))} />
        </Panel>
      )}
      <div className="panel overflow-hidden">
        {selected.length > 0 && <Toolbar><span className="mr-2 font-semibold">{selected.length} selected</span><BulkResultMenu items={cases.filter((c) => selected.includes(c.id)).map((c) => ({ testCase: c, run: openRuns.get(c.id), status: c.status }))} onDone={() => setPicked([])} />{manage && <Button icon={Unlink} busy={busy} onClick={takeOut}>Remove from suite</Button>}</Toolbar>}
        <DataTable
          caption="Test cases in this suite" rows={cases} columns={columns} onRowClick={(c) => navigate(`/cases/${c.id}`)} selection={manage || can('execution.run') ? { selected, onChange: setPicked } : undefined}
          empty={<EmptyState icon={ListChecks} title="This suite is empty" action={manage && others.length > 0 && <Button onClick={() => setDialog('assign')}>Assign test cases</Button>}>Assign existing test cases or create a new one.</EmptyState>}
        />
      </div>
      {dialog === 'edit' && <SuiteForm suite={suite} onClose={() => setDialog(null)} />}
      {dialog === 'delete' && <DeleteSuite suite={suite} caseCount={cases.length} onClose={() => setDialog(null)} onDeleted={() => navigate('/suites', { replace: true })} />}
      {dialog === 'assign' && <AssignToSuite suite={suite} onClose={() => setDialog(null)} />}
    </>
  );
}
