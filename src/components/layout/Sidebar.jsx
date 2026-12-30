import { useEffect, useRef } from 'react';
import { ListFilter, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { Link, NavLink } from 'react-router-dom';
import { usePageTheme, useUi } from '../../context/uiStore';
import { useCan, useScope } from '../../hooks/useApp';
import { Select } from '../common/Fields';
import { NAV_GROUPS } from './navigation';
import { useUnread } from './useUnread';

const itemClass = (active, collapsed) => `relative flex h-8.5 w-full items-center gap-3 rounded-lg px-2.5 font-medium transition-colors ${collapsed ? 'justify-center' : ''} ${active ? 'bg-nav-on font-semibold text-nav-on-ink' : 'text-muted hover:bg-ink/8 hover:text-ink'}`;

function NavItem({ item: { to, label, icon: Icon, end }, collapsed, badge, onNavigate }) {
  return (
    <NavLink
      to={to} end={end} onClick={onNavigate} title={collapsed ? label : undefined} aria-label={label}
      className={({ isActive }) => itemClass(isActive, collapsed)}
    >
      <Icon size={18} className="shrink-0" aria-hidden />{!collapsed && label}
      {badge > 0 && (collapsed
        ? <span data-unread className="absolute top-1.5 right-2 size-2 rounded-full bg-fail" />
        : <span data-unread className="ml-auto rounded-full bg-fail px-1.5 text-xs leading-5 font-bold text-white">{badge}</span>)}
    </NavLink>
  );
}

function NavContent({ collapsed, onNavigate, toggle }) {
  const unread = useUnread().length;
  const { accessible, projectId } = useScope();
  const can = useCan();
  const { setProjectId, toggleRail } = useUi();
  const projectName = accessible.find((p) => p.id === projectId)?.name || 'All projects';
  return (
    <>
      <div className={`flex shrink-0 items-center ${collapsed ? 'flex-col gap-2 pt-4 pb-3' : 'h-16 justify-between pr-3 pl-5'}`}>
        <Link to="/" onClick={onNavigate} aria-label="TestDeck home" className="flex items-center gap-2.5">
          <img src="/favicon.svg" alt="" className="size-8" />
          {!collapsed && <span className="text-lg font-bold tracking-tight">TestDeck</span>}
        </Link>
        {toggle}
      </div>
      {collapsed ? (
        // The project filter stays visible, so nobody wonders where the other records went.
        <button type="button" onClick={toggleRail} aria-label={`Project filter: ${projectName}`} title={projectName} className={`mx-auto mb-3 grid size-9 place-items-center rounded-lg border ${projectId ? '!border-ink/60 bg-ink/14 text-ink' : 'text-muted hover:text-ink'}`}><ListFilter size={18} aria-hidden /></button>
      ) : (
        <div className="px-3 pb-4">
          <Select aria-label="Project" value={projectId} onChange={setProjectId} placeholder="All projects" options={accessible.map((p) => ({ value: p.id, label: p.name }))} className="!border-line !bg-page font-semibold hover:!border-line-strong" />
        </div>
      )}
      <nav aria-label="Main" className="flex-1 space-y-3.5 overflow-y-auto px-3 pt-0.5 pb-4">
        {NAV_GROUPS.map((group, i) => (
          <div key={group.label || i} role="group" aria-label={group.label}>
            {group.label && (collapsed ? <hr className="mx-2 mb-3.5" /> : <p className="mb-1 px-2.5 text-xs font-semibold text-muted" aria-hidden>{group.label}</p>)}
            <div className="space-y-0.5">
              {group.items.filter((item) => !item.permission || can(item.permission)).map((item) => <NavItem key={item.to} item={item} collapsed={collapsed} onNavigate={onNavigate} badge={item.to === '/notifications' ? unread : 0} />)}
            </div>
          </div>
        ))}
      </nav>
    </>
  );
}

export function Sidebar({ open, onClose }) {
  const collapsed = useUi((s) => s.railCollapsed);
  const toggleRail = useUi((s) => s.toggleRail);
  const drawer = useRef(null);
  const theme = usePageTheme();
  const look = theme === 'dark' ? 'frame' : 'border-r bg-surface text-ink';
  useEffect(() => {
    if (open) drawer.current.showModal(); else drawer.current.close();
  }, [open]);
  const Toggle = collapsed ? PanelLeftOpen : PanelLeftClose;
  const label = collapsed ? 'Expand navigation' : 'Collapse navigation';
  return (
    <>
      <aside data-theme={theme} className={`${look} sticky top-0 hidden h-dvh shrink-0 flex-col transition-[width] lg:flex ${collapsed ? 'w-17' : 'w-62'}`}>
        <NavContent
          collapsed={collapsed}
          toggle={(
            <button type="button" onClick={toggleRail} aria-label={label} title={label} className="grid size-8 place-items-center rounded-lg text-muted transition-colors hover:bg-ink/8 hover:text-ink">
              <Toggle size={18} aria-hidden /><span className="sr-only">{collapsed ? 'Expand' : 'Collapse'}</span>
            </button>
          )}
        />
      </aside>
      <dialog ref={drawer} data-theme={theme} aria-label="Navigation" onClose={onClose} onClick={(e) => { if (e.target === drawer.current) onClose(); }} className={`${look} m-0 h-dvh max-h-none w-72 flex-col backdrop:bg-black/50 open:flex lg:!hidden`}>
        {open && <NavContent onNavigate={onClose} />}
      </dialog>
    </>
  );
}
