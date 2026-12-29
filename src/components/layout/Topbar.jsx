import { useEffect, useRef, useState } from 'react';
import { Bell, Bug, Check, ChevronDown, FolderKanban, KeyRound, Layers, ListChecks, LogOut, Menu as MenuIcon, Moon, PlayCircle, Plus, Search, Sparkles, Sun } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useData } from '../../context/dataStore';
import { SIGN_IN, signOut } from '../../context/sessionStore';
import { isDark, usePageTheme, useUi } from '../../context/uiStore';
import { useAction, useCan, useCurrentUser, useScope } from '../../hooks/useApp';
import { setRead } from '../../services/notifications';
import { timeAgo } from '../../utils/format';
import { IconButton } from '../common/Button';
import { Menu } from '../common/Page';
import { Avatar } from '../common/Status';
import { GlobalSearch } from './GlobalSearch';
import { useMyNotifications } from './useUnread';

/** A button with a floating panel that closes on outside click or Escape. */
function Popover({ trigger, children, className }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const theme = usePageTheme();
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (e.type === 'keydown' ? e.key === 'Escape' : !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', close); };
  }, [open]);
  return (
    <div ref={ref} className="relative">
      {trigger({ onClick: () => setOpen((o) => !o), 'aria-expanded': open })}
      {open && <div data-theme={theme} className={`float modal-in absolute right-0 z-30 mt-2 overflow-hidden ${className}`}>{children(() => setOpen(false))}</div>}
    </div>
  );
}

function CreateMenu() {
  const can = useCan();
  const navigate = useNavigate();
  const none = !useScope().accessible.length; // everything else belongs to a project
  // The target page opens its own form when it receives this state.
  const open = (to) => () => navigate(to, { state: { create: true } });
  return (
    <Menu
      button={{ label: <span className="max-md:hidden">Create</span>, ariaLabel: 'Create new', icon: Plus, variant: 'primary' }}
      items={[
        { label: 'Test case', icon: ListChecks, hidden: none || !can('cases.edit'), onClick: () => navigate('/cases/new') },
        { label: 'Test cases with AI', icon: Sparkles, hidden: none || !can('cases.edit'), onClick: () => navigate('/generate') },
        { label: 'Defect', icon: Bug, hidden: none || !can('defects.edit'), onClick: open('/defects') },
        { label: 'Test cycle', icon: PlayCircle, hidden: none || !can('execution.manage'), onClick: open('/execution') },
        { label: 'Test suite', icon: Layers, hidden: none || !can('suites.manage'), onClick: open('/suites') },
        { label: 'Project', icon: FolderKanban, hidden: !can('projects.manage'), onClick: open('/projects') },
      ]}
    />
  );
}

function NotificationBell() {
  const mine = useMyNotifications();
  const unread = mine.filter((n) => !n.read);
  const navigate = useNavigate();
  return (
    <Popover
      className="w-88 max-w-[calc(100vw-2rem)] max-sm:-right-12"
      trigger={(p) => <span className="relative"><IconButton icon={Bell} size={18} className="!size-9" label={`Notifications, ${unread.length} unread`} {...p} />{unread.length > 0 && <span className="pointer-events-none absolute top-1.5 right-1.5 size-2.5 rounded-full border-2 !border-surface bg-fail" />}</span>}
    >
      {(close) => (
        <>
          <div className="flex h-12 items-center justify-between px-4"><h2 className="font-bold">Notifications</h2>{unread.length > 0 && <button type="button" className="link" onClick={() => setRead(unread.map((n) => n.id))}>Mark all read</button>}</div>
          <ul className="max-h-80 divide-y divide-line overflow-y-auto border-y">
            {mine.slice(0, 6).map((n) => (
              <li key={n.id}>
                <button type="button" className={`flex w-full gap-3 px-4 py-3 text-left -outline-offset-2 hover:bg-sunken ${n.read ? '' : 'bg-brand/5'}`} onClick={() => { close(); setRead([n.id]); navigate(n.link); }}>
                  <span className={`mt-1.5 size-2 shrink-0 rounded-full ${n.read ? '' : 'bg-brand'}`} />
                  <span className="min-w-0"><span className={n.read ? '' : 'font-semibold'}>{n.title}</span><span className="block truncate text-muted">{n.body}</span><span className="text-xs text-muted">{timeAgo(n.createdAt)}</span></span>
                </button>
              </li>
            ))}
            {!mine.length && <li className="px-4 py-6 text-center text-muted">You have no notifications.</li>}
          </ul>
          <Link to="/notifications" onClick={close} className="link block px-4 py-3 text-center">See all notifications</Link>
        </>
      )}
    </Popover>
  );
}

const item = 'flex w-full items-center gap-3 rounded-md px-2.5 py-2 text-left font-medium -outline-offset-2 hover:bg-ink/5';

function AccountActions({ me, close }) {
  const [run, busy] = useAction();
  return (
    <>
      <div className="border-b bg-sunken px-4 py-3"><p className="font-bold break-words">{me.name}</p><p className="break-words text-muted">{me.email}</p><p className="text-muted">{me.role}</p></div>
      <div className="p-1.5">
        <Link to="/settings" onClick={close} className={item}><KeyRound size={16} className="text-muted" aria-hidden />Password and devices</Link>
        <button type="button" disabled={busy} onClick={() => run(signOut)} className={item}><LogOut size={16} className="text-muted" aria-hidden />Sign out</button>
      </div>
    </>
  );
}

function UserMenu() {
  const me = useCurrentUser();
  const users = useData((s) => s.users);
  const setUserId = useUi((s) => s.setUserId);
  return (
    <Popover
      className="w-76"
      trigger={(p) => <button type="button" aria-label={`Account: ${me.name}, ${me.role}`} className="flex items-center gap-2.5 rounded-lg p-1 pr-2 text-left transition-colors hover:bg-ink/8" {...p}><Avatar name={me.name} size="size-8 text-xs" /><span className="hidden leading-tight xl:block"><span className="block font-semibold">{me.name}</span><span className="text-xs text-muted">{me.role}</span></span><ChevronDown size={14} className="text-muted max-sm:hidden" aria-hidden /></button>}
    >
      {(close) => (SIGN_IN ? <AccountActions me={me} close={close} /> : (
        <>
          <div className="border-b bg-sunken px-4 py-3"><p className="font-bold">Switch user</p><p className="text-muted">Data is in this browser only, so there are no passwords. Try the app as any role.</p></div>
          <ul className="max-h-96 overflow-y-auto p-1.5">
            {users.filter((u) => u.status === 'Active').map((u) => (
              <li key={u.id}><button type="button" className={`flex w-full items-center gap-3 rounded-md px-2.5 py-1.5 text-left -outline-offset-2 ${u.id === me.id ? 'bg-tint' : 'hover:bg-ink/5'}`} onClick={() => { setUserId(u.id); close(); }}><Avatar name={u.name} size="size-8 text-xs" /><span className="flex-1 leading-tight font-medium">{u.name}<span className="block text-xs font-normal text-muted">{u.role}</span></span>{u.id === me.id && <Check size={16} className="text-brand" aria-label="Current user" />}</button></li>
            ))}
          </ul>
          {/* A page of its own, so leaving a page with unsaved changes asks first. */}
          <div className="border-t p-1.5"><Link to="/logged-out" onClick={close} className={item}><LogOut size={16} className="text-muted" aria-hidden />Log out</Link></div>
        </>
      ))}
    </Popover>
  );
}

export function Topbar({ onMenu }) {
  const { theme, setTheme } = useUi();
  const [searching, setSearching] = useState(false);
  const dark = isDark(theme);
  useEffect(() => {
    const onKey = (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); if (!document.querySelector('dialog[open]')) setSearching(true); } };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);
  return (
    <header data-theme="dark" className="frame lg:sheet-corner sticky top-0 z-20 flex h-16 items-center gap-2 px-4 sm:gap-3 sm:px-6 lg:pr-8 lg:pl-5">
      <IconButton icon={MenuIcon} size={20} label="Open navigation" className="-ml-1.5 lg:hidden" onClick={onMenu} />
      <button type="button" onClick={() => setSearching(true)} aria-label="Search" className="mr-auto flex h-9 min-w-0 items-center gap-2.5 rounded-lg border !border-line bg-page px-3 text-muted transition-colors hover:!border-line-strong hover:text-ink sm:w-full sm:max-w-lg">
        <Search size={16} className="shrink-0" aria-hidden /><span className="hidden truncate sm:inline">Search test cases, defects and pages</span><kbd className="ml-auto hidden shrink-0 rounded bg-ink/10 px-1.5 font-sans text-xs leading-5 md:inline">Ctrl K</kbd>
      </button>
      <CreateMenu />
      <span className="flex items-center gap-1">
        <IconButton icon={dark ? Sun : Moon} size={18} className="!size-9" label={dark ? 'Use light theme' : 'Use dark theme'} onClick={() => setTheme(dark ? 'light' : 'dark')} />
        <NotificationBell />
      </span>
      <UserMenu />
      {searching && <GlobalSearch onClose={() => setSearching(false)} />}
    </header>
  );
}
