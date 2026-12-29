import { useState } from 'react';
import { FolderInput, Layers, Pencil, Plus, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '../../components/common/Button';
import { EmptyState, NeedsProject } from '../../components/common/Feedback';
import { Select } from '../../components/common/Fields';
import { Menu, PageHeader, SEARCH, SearchInput, Toolbar } from '../../components/common/Page';
import { Person, StatusBar, StatusTally } from '../../components/common/Status';
import { AssignToSuite, DeleteSuite, SuiteForm } from '../../components/testsuites/SuiteForm';
import { useCan, useCreateIntent, useLookup, useModules, useScope, useUrlFilters } from '../../hooks/useApp';
import { enhancementLink, enhancementNames } from '../../utils/enhancements';
import { percent, plural } from '../../utils/format';
import { groupBy, summarize } from '../../utils/metrics';

export default function TestSuites() {
  const { suites, cases, accessible } = useScope();
  const { filters, setFilter, clear } = useUrlFilters(['q', 'module']);
  const lookup = useLookup();
  const can = useCan();
  const manage = can('suites.manage');
  const modules = Object.keys(useModules());
  const [editing, setEditing] = useState(null); // suite, 'new' or null
  const [deleting, setDeleting] = useState(null);
  const [assigning, setAssigning] = useState(null);
  useCreateIntent(() => setEditing('new'));

  const bySuite = groupBy(cases, (c) => c.suiteId);
  const shown = suites.filter((s) => `${s.id} ${s.name} ${s.module}`.toLowerCase().includes(filters.q.toLowerCase()) && (!filters.module || s.module === filters.module))
    .sort((a, b) => a.module.localeCompare(b.module) || a.name.localeCompare(b.name));
  const create = manage && accessible.length > 0 && <Button variant="primary" icon={Plus} onClick={() => setEditing('new')}>Create test suite</Button>;

  return (
    <>
      <PageHeader title="Test suites" description="Suites group test cases by module." actions={create} />
      <div className={`panel overflow-hidden ${shown.length ? 'mb-5' : ''}`}>
        <Toolbar>
          <SearchInput value={filters.q} onChange={(q) => setFilter({ q })} placeholder="Search test suites" className={SEARCH} />
          <Select aria-label="Module" value={filters.module} onChange={(module) => setFilter({ module })} options={modules} placeholder="Any module" className="!w-auto" />
        </Toolbar>
        {!shown.length && (suites.length
          ? <EmptyState icon={Layers} title="No test suites match" action={<Button onClick={clear}>Clear filters</Button>} />
          : !accessible.length ? <NeedsProject canCreate={can('projects.manage')} /> : <EmptyState icon={Layers} title="No test suites yet" action={create}>Create a suite for each module you test.</EmptyState>)}
      </div>
      <ul aria-label="Test suites" className="grid gap-5 empty:hidden md:grid-cols-2 xl:grid-cols-3">
        {shown.map((s) => {
          const stats = summarize(bySuite.get(s.id) || []);
          const enhancements = enhancementNames(bySuite.get(s.id) || []);
          return (
            <li key={s.id} className="panel flex flex-col p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0"><Link to={`/suites/${s.id}`} className="row-link text-[0.9375rem]">{s.name}</Link><p className="text-muted">{s.id}, {lookup.projectName(s.projectId)}</p></div>
                <Menu label={`Actions for ${s.name}`} items={[{ label: 'Edit', icon: Pencil, hidden: !manage, onClick: () => setEditing(s) }, { label: 'Delete', icon: Trash2, danger: true, hidden: !manage, onClick: () => setDeleting(s) }]} />
              </div>
              <p className="mt-3 line-clamp-2 text-muted">{s.description || 'No description'}</p>
              <p className="mt-3 mb-4 flex-1"><span className="inline-block rounded-md bg-tint px-2 py-0.5 text-[0.8125rem] font-medium">{s.module}</span></p>
              {enhancements.length > 0 && (
                <p className="mb-4 break-words"><span className="text-muted">{enhancements.length === 1 ? 'Enhancement' : 'Enhancements'}: </span>
                  {enhancements.slice(0, 3).map((name, i) => <span key={name}>{i > 0 && ', '}<Link className="link" to={enhancementLink(name)}>{name}</Link></span>)}
                  {enhancements.length > 3 && <span className="text-muted" title={enhancements.slice(3).join(', ')}> and {enhancements.length - 3} more</span>}
                </p>
              )}
              <div className="mb-2 flex items-baseline justify-between"><span className="font-semibold">{plural(stats.total, 'test case')}</span><span className="text-muted">{stats.passRate == null ? 'No results yet' : `${percent(stats.passRate)} passed`}</span></div>
              <StatusBar summary={stats} />
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t pt-4"><Person user={lookup.user(s.ownerId)} fallback="No owner" /><StatusTally summary={stats} /></div>
              {manage && <Button className="mt-4" icon={FolderInput} onClick={() => setAssigning(s)}>Assign test cases</Button>}
            </li>
          );
        })}
      </ul>
      {editing && <SuiteForm suite={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={editing === 'new' ? (s) => { if (cases.some((c) => c.projectId === s.projectId)) setAssigning(s); } : undefined} />}
      {assigning && <AssignToSuite suite={assigning} onClose={() => setAssigning(null)} />}
      {deleting && <DeleteSuite suite={deleting} caseCount={bySuite.get(deleting.id)?.length || 0} onClose={() => setDeleting(null)} />}
    </>
  );
}
