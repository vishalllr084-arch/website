import { useState } from 'react';
import { FolderKanban, LayoutGrid, List, Pencil, Plus, Trash2 } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '../../components/common/Button';
import { DataTable } from '../../components/common/DataTable';
import { EmptyState } from '../../components/common/Feedback';
import { Select } from '../../components/common/Fields';
import { Menu, PageHeader, SEARCH, SearchInput, Toolbar, ViewSwitch } from '../../components/common/Page';
import { Person, StatusBar, Tag } from '../../components/common/Status';
import { ProjectCard } from '../../components/projects/ProjectCard';
import { DeleteProject, ProjectForm } from '../../components/projects/ProjectForm';
import { useUi } from '../../context/uiStore';
import { useCan, useCreateIntent, useLookup, useScope, useUrlFilters } from '../../hooks/useApp';
import { PROJECT_STATUSES } from '../../utils/constants';
import { formatDate, percent } from '../../utils/format';
import { isOpenDefect, summarize } from '../../utils/metrics';

export default function Projects() {
  const { projects, cases, defects } = useScope({ allProjects: true });
  const { filters, setFilter, clear } = useUrlFilters(['q', 'status']);
  const { projectView: view, setProjectView } = useUi();
  const { user } = useLookup();
  const manage = useCan()('projects.manage');
  const navigate = useNavigate();
  const [editing, setEditing] = useState(null); // project, 'new' or null
  const [deleting, setDeleting] = useState(null);
  useCreateIntent(() => setEditing('new'));

  const rows = projects
    .filter((p) => `${p.id} ${p.key} ${p.name}`.toLowerCase().includes(filters.q.toLowerCase()) && (!filters.status || p.status === filters.status))
    .map((p) => ({ ...p, stats: summarize(cases.filter((c) => c.projectId === p.id)) }));
  const menu = (p) => <Menu label={`Actions for ${p.name}`} items={[{ label: 'Edit', icon: Pencil, hidden: !manage, onClick: () => setEditing(p) }, { label: 'Delete', icon: Trash2, danger: true, hidden: !manage, onClick: () => setDeleting(p) }]} />;

  const columns = [
    { key: 'name', label: 'Project', className: 'min-w-56', render: (p) => <><Link to={`/projects/${p.id}`} className="row-link">{p.name}</Link><span className="block text-muted">{p.id}, {p.key}</span></> },
    { key: 'status', label: 'Status', render: (p) => <Tag>{p.status}</Tag> },
    { key: 'lead', label: 'Lead', sort: (p) => user(p.leadId)?.name, render: (p) => <Person user={user(p.leadId)} /> },
    { key: 'members', label: 'Members', align: 'right', sort: (p) => p.memberIds.length, render: (p) => p.memberIds.length },
    { key: 'cases', label: 'Test cases', align: 'right', sort: (p) => p.stats.total, render: (p) => p.stats.total },
    {
      key: 'progress', label: 'Testing progress', className: 'min-w-52', sort: (p) => p.stats.progress,
      render: (p) => <><StatusBar summary={p.stats} /><span className="mt-1 block text-muted">{percent(p.stats.progress)} executed, {p.stats.passRate == null ? 'no results' : `${percent(p.stats.passRate)} passed`}</span></>,
    },
    { key: 'targetDate', label: 'Target date', className: 'whitespace-nowrap', render: (p) => formatDate(p.targetDate) },
    { key: 'actions', label: 'Actions', sort: false, align: 'right', render: menu },
  ];
  const empty = projects.length
    ? <EmptyState icon={FolderKanban} title="No projects match" action={<Button onClick={clear}>Clear filters</Button>} />
    : (
      <EmptyState icon={FolderKanban} title="No projects yet" action={manage && <Button variant="primary" onClick={() => setEditing('new')}>Create project</Button>}>
        {manage ? 'Create a project to hold suites, test cases and cycles.' : 'Ask a QA manager to add you to a project.'}
      </EmptyState>
    );
  return (
    <>
      <PageHeader title="Projects" description="Each project holds its own suites, test cases, cycles and defects." actions={manage && <Button variant="primary" icon={Plus} onClick={() => setEditing('new')}>Create project</Button>} />
      <div className={`panel overflow-hidden ${rows.length && view !== 'table' ? 'mb-5' : ''}`}>
        <Toolbar>
          <SearchInput value={filters.q} onChange={(q) => setFilter({ q })} placeholder="Search projects" className={SEARCH} />
          <Select aria-label="Status" value={filters.status} onChange={(status) => setFilter({ status })} options={PROJECT_STATUSES} placeholder="Any status" className="!w-auto" />
          <span className="ml-auto" /><ViewSwitch label="View" value={view} onChange={setProjectView} options={[{ id: 'cards', label: 'Card view', icon: LayoutGrid }, { id: 'table', label: 'Table view', icon: List }]} />
        </Toolbar>
        {!rows.length ? empty : view === 'table' && <DataTable caption="Projects" rows={rows} columns={columns} onRowClick={(p) => navigate(`/projects/${p.id}`)} />}
      </div>
      {rows.length > 0 && view !== 'table' && (
        <ul aria-label="Projects" className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {rows.map((p) => <ProjectCard key={p.id} project={p} members={p.memberIds.map(user).filter(Boolean)} openDefects={defects.filter((d) => d.projectId === p.id && isOpenDefect(d)).length} menu={menu(p)} />)}
        </ul>
      )}
      {editing && <ProjectForm project={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      {deleting && <DeleteProject project={deleting} onClose={() => setDeleting(null)} />}
    </>
  );
}
