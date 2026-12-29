import { useMemo, useState } from 'react';
import { Download, Pencil, Plus, Rocket } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Button, IconButton } from '../../components/common/Button';
import { DataTable } from '../../components/common/DataTable';
import { EmptyState, NeedsProject } from '../../components/common/Feedback';
import { Select } from '../../components/common/Fields';
import { Menu, PageHeader, SEARCH, SearchInput, Toolbar } from '../../components/common/Page';
import { StatusBar, StatusTally, Tag } from '../../components/common/Status';
import { EnhancementNameModal } from '../../components/testcases/EnhancementNameModal';
import { useAction, useCan, useScope, useUrlFilters } from '../../hooks/useApp';
import { exportCases } from '../../services/importExport';
import { ENHANCEMENT_STATES, enhancementLink, enhancementState, listEnhancements } from '../../utils/enhancements';
import { percent, plural } from '../../utils/format';
import { isOpenDefect, summarize } from '../../utils/metrics';
import EnhancementDetail from './EnhancementDetail';

function EnhancementList() {
  const { cases, defects, accessible } = useScope();
  const { filters, setFilter, clear } = useUrlFilters(['q', 'state']);
  const can = useCan();
  const navigate = useNavigate();
  const [naming, setNaming] = useState(null); // 'new', an enhancement or null
  const [run] = useAction();

  const all = useMemo(() => listEnhancements(cases).map((e) => {
    const ids = new Set(e.cases.map((c) => c.id));
    const stats = summarize(e.cases);
    return { ...e, stats, state: enhancementState(stats), openDefects: defects.filter((d) => ids.has(d.caseId) && isOpenDefect(d)).length, modules: [...new Set(e.cases.map((c) => c.module).filter(Boolean))].join(', ') };
  }), [cases, defects]);
  const rows = useMemo(() => all.filter((e) => `${e.name} ${e.modules}`.toLowerCase().includes(filters.q.trim().toLowerCase()) && (!filters.state || e.state === filters.state)), [all, filters]);
  const without = cases.length - all.reduce((n, e) => n + e.cases.length, 0);
  const create = can('cases.edit') && accessible.length > 0 && <Button variant="primary" icon={Plus} onClick={() => setNaming('new')}>Create enhancement</Button>;

  const columns = [
    { key: 'name', label: 'Enhancement', className: 'min-w-48', render: (e) => <><Link className="row-link" to={enhancementLink(e.name)}>{e.name}</Link><span className="block text-muted">{e.modules}</span></> },
    { key: 'total', label: 'Test cases', align: 'right', sort: (e) => e.stats.total, render: (e) => e.stats.total },
    { key: 'progress', label: 'Progress', className: 'min-w-36', sort: (e) => e.stats.progress, render: (e) => <><StatusBar summary={e.stats} /><span className="mt-1.5 block text-muted">{e.stats.executed} of {e.stats.total} executed</span></> },
    { key: 'passed', label: 'Passed', align: 'right', className: 'whitespace-nowrap', sort: (e) => e.stats.passRate, render: (e) => (e.stats.passRate == null ? <span className="text-muted">No results</span> : percent(e.stats.passRate)) },
    { key: 'problems', label: 'Failed or blocked', sort: (e) => e.stats.counts.Fail + e.stats.counts.Blocked, render: (e) => (e.stats.counts.Fail + e.stats.counts.Blocked ? <StatusTally summary={e.stats} /> : <span className="text-muted">None</span>) },
    { key: 'openDefects', label: 'Open defects', align: 'right' },
    { key: 'state', label: 'State', sort: (e) => ENHANCEMENT_STATES.indexOf(e.state), render: (e) => <Tag>{e.state}</Tag> },
    {
      key: 'actions', label: 'Actions', sort: false, align: 'right', className: 'whitespace-nowrap',
      render: (e) => (
        <>
          {can('reports.export') && <IconButton icon={Download} label={`Download ${e.name}`} onClick={() => run(() => exportCases(e.cases, { format: 'xlsx', filename: e.name }), `${e.name} downloaded`)} />}
          <Menu label={`Actions for ${e.name}`} items={[{ label: 'Rename', icon: Pencil, hidden: !can('cases.edit'), onClick: () => setNaming(e) }]} />
        </>
      ),
    },
  ];
  return (
    <>
      <PageHeader title="Enhancements" description="Test cases grouped by the enhancement they test, with the progress of each one." actions={create} />
      <div className="panel overflow-hidden">
        <Toolbar>
          <SearchInput value={filters.q} onChange={(q) => setFilter({ q })} placeholder="Search enhancements" className={SEARCH} />
          <Select aria-label="State" value={filters.state} onChange={(state) => setFilter({ state })} options={ENHANCEMENT_STATES} placeholder="Any state" className="!w-auto" />
          {without > 0 && <Link className="link ml-auto" to="/cases?enhancement=none">{plural(without, 'test case')} without an enhancement</Link>}
        </Toolbar>
        <DataTable
          caption="Enhancements" rowKey="key" rows={rows} columns={columns} onRowClick={(e) => navigate(enhancementLink(e.name))}
          empty={all.length
            ? <EmptyState icon={Rocket} title="No enhancements match" action={<Button onClick={clear}>Clear filters</Button>} />
            : !accessible.length ? <NeedsProject canCreate={can('projects.manage')} /> : <EmptyState icon={Rocket} title="No enhancements yet" action={create}>Create one and assign its test cases, or fill in Enhancement when you import a file.</EmptyState>}
        />
      </div>
      {naming && (
        <EnhancementNameModal
          enhancement={naming === 'new' ? null : naming} names={all.map((e) => e.name)} onClose={() => setNaming(null)}
          onDone={(name) => { if (naming === 'new') navigate(enhancementLink(name)); setNaming(null); }}
        />
      )}
    </>
  );
}

/** The name is in the query, because it can contain any character. */
export default function Enhancements() {
  const [params] = useSearchParams();
  const name = params.get('name')?.trim();
  return name ? <EnhancementDetail key={name} name={name} /> : <EnhancementList />;
}
