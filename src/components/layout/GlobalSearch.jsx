import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCan, useScope } from '../../hooks/useApp';
import { enhancementLink, listEnhancements } from '../../utils/enhancements';
import { plural } from '../../utils/format';
import { Modal } from '../common/Overlay';
import { SearchInput } from '../common/Page';
import { NAV_GROUPS } from './navigation';

const PAGES = NAV_GROUPS.flatMap((g) => g.items).map((p) => ({ ...p, id: p.to, name: p.label, hint: 'Page' }));

export function GlobalSearch({ onClose }) {
  const scope = useScope({ allProjects: true });
  const can = useCan();
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);

  const groups = useMemo(() => {
    const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    const find = (label, list, to, text) => ({
      label,
      items: list.filter((r) => { const hay = text(r).toLowerCase(); return words.every((w) => hay.includes(w)); })
        .slice(0, 5).map((r) => ({ id: r.id, hint: r.hint || r.id, name: r.name || r.title, to: to(r) })),
    });
    return [
      find('Test cases', scope.cases, (r) => `/cases/${r.id}`, (r) => `${r.id} ${r.name} ${r.module} ${r.scenario}`),
      find('Defects', scope.defects, (r) => `/defects/${r.id}`, (r) => `${r.id} ${r.title} ${r.module}`),
      find('Enhancements', listEnhancements(scope.cases).map((e) => ({ id: e.key, name: e.name, hint: plural(e.cases.length, 'test') })), (r) => enhancementLink(r.name), (r) => r.name),
      find('Test suites', scope.suites, (r) => `/suites/${r.id}`, (r) => `${r.id} ${r.name} ${r.module}`),
      find('Test cycles', scope.cycles, (r) => `/execution/${r.id}`, (r) => `${r.id} ${r.name} ${r.build}`),
      find('Projects', scope.projects, (r) => `/projects/${r.id}`, (r) => `${r.id} ${r.name} ${r.key}`),
      find('Pages', PAGES.filter((p) => !p.permission || can(p.permission)), (p) => p.to, (p) => p.name),
    ].filter((g) => g.items.length);
  }, [q, scope, can]);
  const flat = groups.flatMap((g) => g.items);
  const go = (item) => { onClose(); navigate(item.to); };
  const onKeyDown = (e) => {
    if (!flat.length) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => (a + (e.key === 'ArrowDown' ? 1 : -1) + flat.length) % flat.length); }
    if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); go(flat[active] || flat[0]); }
  };
  return (
    <Modal title="Search" onClose={onClose}>
      <div onKeyDown={onKeyDown} className="min-h-64">
        <SearchInput value={q} onChange={(v) => { setQ(v); setActive(0); }} placeholder="Name, ID, module or build" />
        {!q.trim() && <p className="mt-4 text-muted">Find test cases, defects, enhancements, suites, cycles, projects and pages. Use the arrow keys and Enter to open a result.</p>}
        {q.trim() && !flat.length && <p className="mt-4 text-muted">Nothing matches your search. Check the spelling or try fewer words.</p>}
        {groups.map((g) => (
          <section key={g.label} className="mt-4">
            <h3 className="mb-1 font-semibold text-muted">{g.label}</h3>
            {g.items.map((item) => {
              const on = flat[active] === item;
              return <button key={item.id} type="button" onClick={() => go(item)} onMouseMove={() => setActive(flat.indexOf(item))} className={`flex w-full gap-3 rounded-lg px-3 py-2 text-left ${on ? 'bg-tint' : ''}`}><span className="w-20 shrink-0 text-muted">{item.hint}</span><span className="min-w-0 truncate">{item.name}</span></button>;
            })}
          </section>
        ))}
      </div>
    </Modal>
  );
}
