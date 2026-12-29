import { useId, useLayoutEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { createPortal } from 'react-dom';
import { Button, IconButton } from './Button';

/** Native <dialog>: focus trapping, Escape and focus restore come from the browser. */
function Dialog({ title, onClose, children, footer, className, onSubmit, dismissable = true }) {
  const ref = useRef(null);
  const titleId = useId();
  // A layout effect, so the dialog closes while still on the page and focus can return.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el.open) el.showModal();
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = document.querySelectorAll('dialog[open]').length > 1 ? 'hidden' : ''; el.close(); };
  }, []);
  const Body = onSubmit ? 'form' : 'div';
  // Rendered at the end of the page, so a dialog opened inside a form is not nested in that form.
  return createPortal(
    <dialog
      ref={ref} aria-labelledby={titleId}
      className={`fixed flex-col overflow-hidden border-line bg-surface p-0 text-ink shadow-float backdrop:bg-[#0b1020]/50 open:flex ${className}`}
      onCancel={(e) => { if (e.target !== ref.current) return; e.preventDefault(); onClose(); }}
      onMouseDown={(e) => { if (dismissable && e.target === ref.current) onClose(); }}
    >
      <Body className="flex min-h-0 flex-1 flex-col" noValidate={onSubmit ? true : undefined} onSubmit={onSubmit && ((e) => { e.preventDefault(); e.stopPropagation(); onSubmit(); })}>
        <header className="flex items-center min-h-16 justify-between gap-3 border-b px-6 py-3">
          <h2 id={titleId} className="min-w-0 text-lg leading-6 font-bold break-words">{title}</h2>
          <IconButton icon={X} label="Close" onClick={onClose} />
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">{children}</div>
        {footer && <footer className="flex flex-wrap items-center justify-end gap-2 border-t bg-sunken px-6 py-3.5">{footer}</footer>}
      </Body>
    </dialog>,
    document.body,
  );
}

const WIDTHS = { sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-3xl', xl: 'max-w-5xl', '2xl': 'max-w-6xl' };

export function Modal({ size = 'md', ...props }) {
  return <Dialog {...props} className={`modal-in m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] rounded-2xl border ${WIDTHS[size]}`} />;
}

/** For filters: the list next to it shows their effect straight away. */
export function Drawer({ size = 'md', ...props }) {
  return <Dialog {...props} className={`drawer-in my-0 mr-0 ml-auto h-dvh max-h-none w-full border-l ${WIDTHS[size]}`} />;
}

/** Forms are not dismissed by clicking outside, so typed text is not lost by accident. */
export function FormModal({ submitLabel, busy, onClose, ...props }) {
  return (
    <Modal
      {...props} onClose={onClose} dismissable={false}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" type="submit" busy={busy}>{submitLabel}</Button></>}
    />
  );
}

export function ConfirmDialog({ title, children, confirmLabel, onConfirm, onClose, busy, danger = true }) {
  return (
    <Modal
      size="sm" title={title} onClose={onClose}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm} busy={busy}>{confirmLabel}</Button></>}
    >
      {children}
    </Modal>
  );
}
