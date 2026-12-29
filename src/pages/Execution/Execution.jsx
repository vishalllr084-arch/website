import { useState } from 'react';
import { Pencil, PlayCircle, Plus, Trash2 } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '../../components/common/Button';
import { DataTable } from '../../components/common/DataTable';
import { EmptyState, NeedsProject } from '../../components/common/Feedback';
import { Select } from '../../components/common/Fields';
import { ConfirmDialog } from '../../components/common/Overlay';
import { Menu, PageHeader, SEARCH, SearchInput, Toolbar } from '../../components/common/Page';
import { StatusBar, Tag } from '../../components/common/Status';
import { CycleForm } from '../../components/execution/CycleForm';
import { useAction, useCan, useCreateIntent, useLookup, useScope, useUrlFilters } from '../../hooks/useApp';
import { deleteCycle } from '../../services/executions';
import { CYCLE_STATUSES } from '../../utils/constants';
import { formatDate, percent } from '../../utils/format';
import { groupBy, summarize } from '../../utils/metrics';

export default function Execution() {
  const { cycles, runs, accessible } = useScope();
  const { filters, setFilter, clear } = useUrlFilters(['q', 'status']);
  const { projectName } = useLookup();
  const can = useCan();
  const manage = can('execution.manage');
  const navigate = useNavigate();
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  useCreateIntent(() => setEditing('new'));
  const [run, busy] = useAction();
  const byCycle = groupBy(runs, (r) => r.cycleId);
  const rows = cycles
    .filter((c) => `${c.id} ${c.name} ${c.build} ${projectName(c.projectId)}`.toLowerCase().includes(filters.q.toLowerCase()) && (!filters.status || c.status === filters.status))
    .map((c) => ({ ...c, stats: summarize(byCycle.get(c.id) || []) }));
  const create = manage && accessible.length > 0 && <Button variant="primary" icon={Plus} onClick={() => setEditing('new')}>Create test cycle</Button>;
  const columns = [
    { key: 'name', label: 'Test cycle', className: 'min-w-56', render: (c) => <><Link to={`/execution/${c.id}`} className="row-link">{c.name}</Link><span className="block text-muted">{c.id}, {projectName(c.projectId)}</span></> },
    { key: 'status', label: 'Status', sort: (c) => CYCLE_STATUSES.indexOf(c.status), render: (c) => <Tag>{c.status}</Tag> },
    { key: 'environment', label: 'Environment', render: (c) => <>{c.environment}<span className="block text-muted">{c.build || 'No build'}</span></> },
    { key: 'progress', label: 'Progress', className: 'min-w-56', sort: (c) => c.stats.progress, render: (c) => <><StatusBar summary={c.stats} /><span className="mt-1 block text-muted">{c.stats.executed} of {c.stats.total} executed</span></> },
    { key: 'passRate', label: 'Passed', align: 'right', sort: (c) => c.stats.passRate, render: (c) => percent(c.stats.passRate) },
    { key: 'startDate', label: 'Dates', className: 'whitespace-nowrap', render: (c) => <>{formatDate(c.startDate)}<span className="block text-muted">{c.endDate ? `to ${formatDate(c.endDate)}` : 'No end date'}</span></> },
    { key: 'actions', label: 'Actions', sort: false, align: 'right', render: (c) => <Menu label={`Actions for ${c.name}`} items={[{ label: 'Edit', icon: Pencil, hidden: !manage, onClick: () => setEditing(c) }, { label: 'Delete', icon: Trash2, danger: true, hidden: !manage, onClick: () => setDeleting(c) }]} /> },
  ];
  return (
    <>
      <PageHeader title="Test execution" description="A test cycle is one pass over a set of test cases on a given build." actions={create} />
      <div className="panel overflow-hidden">
        <Toolbar>
          <SearchInput value={filters.q} onChange={(q) => setFilter({ q })} placeholder="Search test cycles" className={SEARCH} />
          <Select aria-label="Status" value={filters.status} onChange={(status) => setFilter({ status })} options={CYCLE_STATUSES} placeholder="Any status" className="!w-auto" />
        </Toolbar>
        <DataTable
          caption="Test cycles" rows={rows} columns={columns} initialSort={{ key: 'startDate', desc: true }} onRowClick={(c) => navigate(`/execution/${c.id}`)}
          empty={cycles.length
            ? <EmptyState icon={PlayCircle} title="No test cycles match" action={<Button onClick={clear}>Clear filters</Button>} />
            : !accessible.length ? <NeedsProject canCreate={can('projects.manage')} /> : <EmptyState icon={PlayCircle} title="No test cycles yet" action={create}>Create a cycle to run test cases and record results.</EmptyState>}
        />
      </div>
      {editing && <CycleForm cycle={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={editing === 'new' ? (c) => navigate(`/execution/${c.id}`) : undefined} />}
      {deleting && (
        <ConfirmDialog title={`Delete ${deleting.name}?`} confirmLabel="Delete cycle" busy={busy} onClose={() => setDeleting(null)} onConfirm={async () => { if (await run(() => deleteCycle(deleting.id), `${deleting.name} deleted`)) setDeleting(null); }}>
          Every result recorded in this cycle is deleted too. Test cases and defects are kept. It cannot be undone.
        </ConfirmDialog>
      )}
    </>
  );
}
