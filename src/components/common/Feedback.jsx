import { Component, useEffect, useRef } from 'react';
import { AlertTriangle, CheckCircle2, FolderKanban, Loader2, X } from 'lucide-react';
import { useRouteError } from 'react-router-dom';
import { useToasts } from '../../context/uiStore';
import { Button } from './Button';

/** Shown where records need a project and there is none yet. */
export function NeedsProject({ canCreate }) {
  return (
    <EmptyState icon={FolderKanban} title="Start with a project" action={canCreate && <Button variant="primary" to="/projects" state={{ create: true }}>Create project</Button>}>
      {canCreate ? 'Suites, test cases, cycles and defects all belong to a project.' : 'Ask a QA manager to create one or add you to it.'}
    </EmptyState>
  );
}

export function EmptyState({ icon: Icon, title, children, action }) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      {Icon && <span className="mb-4 grid size-14 place-items-center rounded-2xl bg-tint text-tint-ink"><Icon size={24} aria-hidden /></span>}
      <h3 className="text-base font-bold">{title}</h3>
      {children && <p className="mt-1 max-w-sm text-muted">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function PageLoader({ label = 'Loading' }) {
  return <div role="status" className="grid min-h-[50vh] place-items-center text-muted"><span className="flex items-center gap-2"><Loader2 size={18} className="animate-spin" aria-hidden />{label}</span></div>;
}

export function ErrorPanel({ title, message, onRetry, retryLabel = 'Try again' }) {
  return (
    <div role="alert" className="grid min-h-[50vh] place-items-center p-6">
      <EmptyState icon={AlertTriangle} title={title} action={<Button variant="primary" onClick={onRetry}>{retryLabel}</Button>}>{message}</EmptyState>
    </div>
  );
}

/** Shown by the router when a page throws while rendering. */
export function RouteError() {
  const error = useRouteError();
  return <ErrorPanel title="This page could not be displayed" message={error?.message} onRetry={() => window.location.reload()} retryLabel="Reload page" />;
}

/** Shown when the code of a page did not arrive: the app was being updated, or the connection was lost. */
export function PageNotLoaded() {
  return <ErrorPanel title="This page did not load" message="TestDeck may have just been updated, or the connection was lost. Your data is safe." onRetry={() => window.location.reload()} retryLabel="Reload page" />;
}

/** Last resort for errors outside the router. */
export class ErrorBoundary extends Component {
  state = { error: null };
  static getDerivedStateFromError(error) { return { error }; }
  render() {
    if (!this.state.error) return this.props.children;
    return <ErrorPanel title="The app stopped working" message={this.state.error.message} onRetry={() => window.location.reload()} retryLabel="Reload page" />;
  }
}

export function Toasts() {
  const { toasts, dismiss } = useToasts();
  const ref = useRef(null);
  // As a popover, messages stay above open dialogs. Re-showing moves them back to the top.
  useEffect(() => {
    if (!toasts.length || !ref.current.showPopover) return;
    ref.current.hidePopover();
    ref.current.showPopover();
  }, [toasts]);
  return (
    <div ref={ref} popover="manual" aria-live="polite" className="pointer-events-none fixed inset-x-4 top-3 bottom-auto z-50 m-0 w-auto flex-col items-center gap-2 overflow-visible bg-transparent open:flex">
      {toasts.map((t) => (
        <div key={t.id} role={t.tone === 'error' ? 'alert' : undefined} className="modal-in pointer-events-auto flex max-w-sm items-start gap-2.5 rounded-xl bg-[#161d2e] px-4 py-3 font-medium text-white shadow-float dark:border dark:!border-line-strong dark:bg-[#27304a]">
          {t.tone === 'error' ? <AlertTriangle size={18} className="mt-0.5 shrink-0 text-blocked" aria-hidden /> : <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-[#2cc79b]" aria-hidden />}
          <p>{t.message}</p>
          <button type="button" aria-label="Dismiss" className="mt-0.5 opacity-70 hover:opacity-100" onClick={() => dismiss(t.id)}><X size={16} aria-hidden /></button>
        </div>
      ))}
    </div>
  );
}
