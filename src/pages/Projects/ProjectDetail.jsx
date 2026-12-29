import { useState } from 'react';
import { ExternalLink, FolderX, Pencil, Trash2 } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ActivityList } from '../../components/common/ActivityList';
import { Button } from '../../components/common/Button';
import { EmptyState } from '../../components/common/Feedback';
import { Details, Menu, PageHeader, Panel } from '../../components/common/Page';
import { Person, StatusBar, Tag } from '../../components/common/Status';
import { StatusOverview } from '../../components/common/StatusSummary';
import { DeleteProject, ProjectForm } from '../../components/projects/ProjectForm';
import { useCan, useLookup, useScope } from '../../hooks/useApp';
import { CASE_STATUSES } from '../../utils/constants';
import { formatDate, plural } from '../../utils/format';
import { isOpenDefect, summarize } from '../../utils/metrics';

function ProgressRow({ to, name, note, items }) {
  return (
    <li className="grid items-center gap-x-4 gap-y-1 px-5 py-3.5 sm:grid-cols-[1fr_12rem]">
      <div><Link className="row-link" to={to}>{name}</Link><div className="text-muted">{note}</div></div>
      <StatusBar items={items} />
    </li>
  );
}

export default function ProjectDetail() {
  const { id } = useParams();
  const scope = useScope({ allProjects: true });
  const { user } = useLookup();
  const manage = useCan()('projects.manage');
  const navigate = useNavigate();
  const [dialog, setDialog] = useState(null);
  const project = scope.projects.find((p) => p.id === id);
  if (!project) return <EmptyState icon={FolderX} title={`${id} was not found`} action={<Button to="/projects">See all projects</Button>}>It may have been deleted, or you are not a member.</EmptyState>;

  const mine = (list) => list.filter((r) => r.projectId === id);
  const cases = mine(scope.cases);
  const suites = mine(scope.suites);
  const cycles = mine(scope.cycles);
  const runs = mine(scope.runs);
  const stats = summarize(cases);
  const openDefects = mine(scope.defects).filter(isOpenDefect).length;
  return (
    <>
      <PageHeader
        back={{ to: '/projects', label: 'projects' }} title={project.name} description={project.description}
        actions={manage && (
          <>
            <Button icon={Pencil} variant="primary" onClick={() => setDialog('edit')}>Edit project</Button>
            <Menu items={[{ label: 'Delete', icon: Trash2, danger: true, onClick: () => setDialog('delete') }]} />
          </>
        )}
      />
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-5">
          <Panel deck title="Testing progress" description={`${stats.executed} of ${plural(stats.total, 'test case')} executed, ${plural(openDefects, 'open defect')}`}>
            <StatusOverview summary={stats} statuses={CASE_STATUSES} items={cases.map((c) => ({ id: c.id, status: c.status, label: `${c.id} ${c.name}`, to: `/cases/${c.id}` }))} empty="Add test cases to start tracking progress." />
          </Panel>
          <Panel title="Test suites" flush>
            {suites.length ? (
              <ul className="divide-y divide-line border-t">
                {suites.map((s) => {
                  const items = cases.filter((c) => c.suiteId === s.id);
                  return <ProgressRow key={s.id} to={`/suites/${s.id}`} name={s.name} note={`${s.module}, ${plural(items.length, 'test case')}`} items={items} />;
                })}
              </ul>
            ) : <p className="px-5 pb-5 text-muted">No suites yet. <Link className="link" to="/suites">Go to test suites</Link></p>}
          </Panel>
          <Panel title="Test cycles" flush>
            {cycles.length ? (
              <ul className="divide-y divide-line border-t">
                {cycles.map((c) => <ProgressRow key={c.id} to={`/execution/${c.id}`} name={c.name} note={<span className="flex gap-3"><Tag>{c.status}</Tag><span>{c.environment}, build {c.build || 'not set'}</span></span>} items={runs.filter((r) => r.cycleId === c.id)} />)}
              </ul>
            ) : <p className="px-5 pb-5 text-muted">No cycles yet. <Link className="link" to="/execution">Go to test execution</Link></p>}
          </Panel>
          <Panel title="Recent activity"><ActivityList projectId={id} limit={8} /></Panel>
        </div>
        <div className="space-y-5">
          <Panel title="Project information">
            <Details className="grid-cols-2" items={[['ID', project.id], ['Key', project.key], ['Status', <Tag key="s">{project.status}</Tag>], ['Lead', <Person key="l" user={user(project.leadId)} />], ['Start date', formatDate(project.startDate)], ['Target date', formatDate(project.targetDate)]]} />
          </Panel>
          <Panel title="Environments">
            <ul className="space-y-2">
              {project.environments.map((e, i) => (
                <li key={e.id || i}>
                  <span className="font-semibold">{e.name}</span>
                  {/^https?:\/\//i.test(e.url)
                    ? <a className="link flex items-center gap-1 break-all" href={e.url} target="_blank" rel="noreferrer">{e.url}<ExternalLink size={13} className="shrink-0" aria-hidden /></a>
                    : <p className="text-muted">No URL</p>}
                </li>
              ))}
            </ul>
          </Panel>
          <Panel title="Members">
            <ul className="space-y-2">{project.memberIds.map((m) => <li key={m} className="flex items-center justify-between gap-2"><Person user={user(m)} /><span className="text-muted">{user(m)?.role}</span></li>)}</ul>
          </Panel>
        </div>
      </div>
      {dialog === 'edit' && <ProjectForm project={project} onClose={() => setDialog(null)} />}
      {dialog === 'delete' && <DeleteProject project={project} onClose={() => setDialog(null)} onDeleted={() => navigate('/projects', { replace: true })} />}
    </>
  );
}
