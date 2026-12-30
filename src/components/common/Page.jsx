import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronRight, MoreHorizontal, Search } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { usePageTheme } from '../../context/uiStore';
import { useTitle } from '../../hooks/useApp';
import { moduleOf } from '../layout/navigation';
import { Button, IconButton } from './Button';

const sentence = (text) => text.charAt(0).toUpperCase() + text.slice(1);

/** back: { to, label } shows a breadcrumb to the parent page. Pages without one show the icon of their module, as in the sidebar. children go under the title. showIcon: also on a page with a breadcrumb. pinned: for a long form, stays in view while the page scrolls; on a phone only the actions do. */
export function PageHeader({ title, description, actions, back, showIcon = !back, pinned, children }) {
  useTitle(typeof title === 'string' ? title : undefined);
  const Icon = moduleOf(useLocation().pathname)?.icon;
  return (
    <header className={pinned ? 'max-sm:contents sm:sticky sm:top-16 sm:z-10 sm:-mx-6 sm:-mt-4 sm:mb-2 sm:bg-page sm:px-6 sm:py-4 lg:-mx-8 lg:px-8' : 'mb-6'}>
      {back && (
        <nav aria-label="Breadcrumb" className="mb-2 flex min-w-0 items-center gap-1.5 text-muted">
          <Link to={back.to} className="shrink-0 font-medium hover:text-brand hover:underline">{sentence(back.label)}</Link>
          <ChevronRight size={14} className="shrink-0" aria-hidden /><span className="truncate" aria-current="page">{title}</span>
        </nav>
      )}
      <div className={`flex flex-wrap items-center justify-between gap-x-6 gap-y-3 ${pinned ? 'max-sm:contents' : ''}`}>
        <div className="flex min-w-0 items-center gap-4">
          {showIcon && Icon && <span className="panel grid size-12 shrink-0 place-items-center text-brand max-sm:hidden"><Icon size={22} aria-hidden /></span>}
          <div className="min-w-0">
            <h1 className="text-[1.625rem] leading-8 font-bold break-words sm:text-[1.75rem] sm:leading-9">{title}</h1>
            {description && <p className="mt-0.5 max-w-2xl text-muted">{description}</p>}
          </div>
        </div>
        {actions && <div className={`flex flex-wrap items-center gap-2 ${pinned ? 'max-sm:sticky max-sm:top-16 max-sm:z-10 max-sm:-mx-4 max-sm:mb-3 max-sm:bg-page max-sm:px-4 max-sm:py-3' : ''}`}>{actions}</div>}
      </div>
      {children}
    </header>
  );
}

/** deck: the panel for the results of the tests, navy in the dark theme. */
export function Panel({ title, description, actions, children, className = '', flush, deck }) {
  return (
    <section className={`${deck ? 'deck' : 'panel'} min-w-0 ${className}`}>
      {title && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-4 pb-3">
          <div className="min-w-0"><h2 className="text-base font-bold">{title}</h2>{description && <p className="text-muted">{description}</p>}</div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
      )}
      <div className={flush ? 'overflow-hidden rounded-b-[0.8125rem]' : title ? 'px-5 pb-5' : 'p-5'}>{children}</div>
    </section>
  );
}

/** The row of filters and actions above a list. */
export function Toolbar({ children }) {
  return <div className="flex flex-wrap items-center gap-2 border-b px-5 py-3.5 last:border-b-0">{children}</div>;
}

/** tabs: [{ id, label, count? }] */
export function Tabs({ tabs, value, onChange, className = '' }) {
  return (
    <div role="tablist" className={`flex gap-6 overflow-x-auto overflow-y-hidden shadow-[inset_0_-1px_0_var(--line)] ${className}`}>
      {tabs.map((t) => (
        <button
          key={t.id} type="button" role="tab" aria-selected={value === t.id} onClick={() => onChange(t.id)}
          className={`flex h-11 items-center gap-2 border-b-2 font-semibold whitespace-nowrap -outline-offset-2 ${value === t.id ? '!border-brand text-brand' : '!border-transparent text-muted hover:text-ink'}`}
        >
          {t.label}{t.count != null && <span className={`rounded-full px-2 text-xs leading-5 tabular-nums ${value === t.id ? 'bg-tint' : 'bg-ink/7'}`}>{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

/** Switch between a few views. options: [{ id, label, icon }] */
export function ViewSwitch({ label, options, value, onChange }) {
  return (
    <div role="group" aria-label={label} className="inline-flex h-9 rounded-lg border !border-line-strong bg-surface p-0.5">
      {options.map(({ id, label: text, icon: Icon }) => (
        <button key={id} type="button" aria-label={text} title={text} aria-pressed={value === id} onClick={() => onChange(id)} className={`grid w-9 place-items-center rounded-md ${value === id ? 'bg-tint text-tint-ink' : 'text-muted hover:text-ink'}`}><Icon size={16} aria-hidden /></button>
      ))}
    </div>
  );
}

export function SearchInput({ value, onChange, placeholder, className = '' }) {
  return (
    <div className={`relative ${className}`}>
      <Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" aria-hidden />
      <input type="search" className="input !pl-9" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} />
    </div>
  );
}

/** Grows to the space that is left, so the other filters stay on the same line. For a search in a toolbar. */
export const SEARCH = 'w-full sm:w-auto sm:grow sm:basis-48 sm:max-w-80';

/** items: [{ label, icon, color, onClick, danger, hidden, disabled }]. button.content replaces the usual button with your own. */
export function Menu({ items, label = 'More actions', button }) {
  const [box, setBox] = useState(null); // fixed position, so tables do not clip the menu
  const ref = useRef(null);
  const theme = usePageTheme();
  const shown = items.filter((i) => !i.hidden);
  useEffect(() => {
    if (!box) return undefined;
    const close = (e) => {
      if (e.type !== 'keydown' ? ref.current?.contains(e.target) : e.key !== 'Escape') return;
      if (e.type === 'keydown') e.preventDefault(); // Escape closes the menu, not the dialog around it
      setBox(null);
    };
    const events = ['mousedown', 'keydown', 'scroll'];
    events.forEach((n) => document.addEventListener(n, close, true));
    ref.current.querySelector('[role="menuitem"]')?.focus();
    return () => events.forEach((n) => document.removeEventListener(n, close, true));
  }, [box]);
  if (!shown.length) return null;
  const toggle = (e) => {
    if (box) { setBox(null); return; }
    const r = e.currentTarget.getBoundingClientRect();
    const up = r.bottom + Math.min(shown.length * 36 + 16, 320) > window.innerHeight;
    setBox({ right: Math.max(8, document.documentElement.clientWidth - r.right), ...(up ? { bottom: window.innerHeight - r.top + 6 } : { top: r.bottom + 6 }) });
  };
  const move = (e) => {
    if (!['ArrowDown', 'ArrowUp'].includes(e.key)) return;
    e.preventDefault();
    const options = [...ref.current.querySelectorAll('[role="menuitem"]')];
    options[(options.indexOf(document.activeElement) + (e.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length]?.focus();
  };
  return (
    <div ref={ref} className="inline-block" onKeyDown={move}>
      {button?.content ? (
        <button type="button" aria-label={button.ariaLabel} title={button.ariaLabel} aria-haspopup="menu" aria-expanded={!!box} onClick={toggle} className="inline-flex items-center gap-1 rounded-full pr-1 hover:bg-ink/6">{button.content}<ChevronDown size={14} className="text-muted" aria-hidden /></button>
      ) : button
        ? <Button icon={button.icon} variant={button.variant} aria-label={button.ariaLabel} aria-haspopup="menu" aria-expanded={!!box} onClick={toggle}>{button.label}<ChevronDown size={14} className="-mr-1 opacity-70" aria-hidden /></Button>
        : <IconButton icon={MoreHorizontal} label={label} aria-haspopup="menu" aria-expanded={!!box} onClick={toggle} />}
      {box && (
        <div role="menu" data-theme={theme} style={box} className="float modal-in fixed z-40 max-h-80 min-w-48 overflow-y-auto p-1.5 text-left">
          {shown.map(({ label: text, icon: Icon, color, onClick, danger, disabled }) => (
            <button key={text} type="button" role="menuitem" disabled={disabled} onClick={() => { setBox(null); onClick(); }} className={`flex h-8.5 w-full items-center gap-2.5 rounded-md px-2.5 font-medium -outline-offset-2 disabled:opacity-40 ${danger ? 'text-fail hover:bg-fail/10' : 'hover:bg-ink/6'}`}>
              {Icon && <Icon size={16} className={danger ? '' : 'text-muted'} style={color && { color }} aria-hidden />}{text}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** items: [[label, value], ...] */
export function Details({ items, className = 'sm:grid-cols-2' }) {
  return (
    <dl className={`grid gap-x-6 gap-y-4 ${className}`}>
      {items.map(([label, value]) => <div key={label} className="min-w-0"><dt className="text-[0.8125rem] font-medium text-muted">{label}</dt><dd className="mt-1 break-words whitespace-pre-line">{value || <span className="text-muted">Not set</span>}</dd></div>)}
    </dl>
  );
}
