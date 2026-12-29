import { useId } from 'react';
import { AlertTriangle, CheckCircle2, Copy, Info, MinusCircle, XCircle } from 'lucide-react';

export const STEPS = ['Upload file', 'Map columns', 'Preview', 'Validate', 'Confirm', 'Summary'];

/** Where the person is in the wizard. */
export function WizardSteps({ current }) {
  return (
    <div className="mb-6">
      <div className="flex items-baseline justify-between gap-3 md:hidden"><p className="font-bold">{STEPS[current]}</p><p className="text-muted">Step {current + 1} of {STEPS.length}</p></div>
      <ol className="mt-2 flex gap-1.5 md:mt-0 md:gap-3" aria-label="Import steps">
        {STEPS.map((label, i) => {
          const state = i < current ? 'done' : i === current ? 'current' : 'next';
          return (
            <li key={label} aria-current={state === 'current' ? 'step' : undefined} className="min-w-0 flex-1">
              <span className={`block h-1 rounded-full ${state === 'next' ? 'bg-line' : 'bg-brand'}`} />
              <span className={`mt-2 flex items-center gap-1.5 max-md:sr-only ${state === 'current' ? 'font-bold' : state === 'done' ? 'font-medium' : 'font-medium text-muted'}`}>
                {state === 'done' ? <CheckCircle2 size={15} className="shrink-0 text-brand" aria-label="Done" role="img" /> : <span className="tabular-nums">{i + 1}.</span>}<span className="truncate">{label}</span>
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export const LEVELS = {
  error: { icon: XCircle, color: 'text-fail' }, review: { icon: AlertTriangle, color: 'text-blocked' }, note: { icon: Info, color: 'text-muted' },
  ok: { icon: CheckCircle2, color: 'text-pass' }, duplicate: { icon: Copy, color: 'text-brand' }, removed: { icon: MinusCircle, color: 'text-muted' },
};

export function Message({ level, children }) {
  const { icon: Icon, color } = LEVELS[level];
  return <p className="flex min-w-0 items-start gap-2"><Icon size={16} className={`mt-0.5 shrink-0 ${color}`} aria-hidden /><span className="min-w-0 break-words">{children}</span></p>;
}

/** A message in a tinted box, for things that need a decision. */
export function Notice({ level, children, role }) {
  const tint = { error: 'border-fail/40 bg-fail/8', review: 'border-blocked/50 bg-blocked/10', ok: 'border-pass/40 bg-pass/8' }[level] || 'bg-sunken';
  return <div role={role} className={`rounded-lg border px-4 py-3 ${tint}`}><Message level={level}>{children}</Message></div>;
}

export function Check({ label, hint, checked, onChange, disabled }) {
  const id = useId();
  return (
    <div className="flex items-start gap-3">
      <input id={id} type="checkbox" className="mt-0.5" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} aria-describedby={hint ? `${id}-hint` : undefined} />
      <div className="min-w-0"><label htmlFor={id} className={`font-semibold ${disabled ? 'text-muted' : 'cursor-pointer'}`}>{label}</label>{hint && <p id={`${id}-hint`} className="text-muted">{hint}</p>}</div>
    </div>
  );
}

export function Progress({ value, label }) {
  return (
    <div>
      <div className="flex justify-between gap-3"><span role="status">{label}</span><span className="text-muted tabular-nums">{Math.round(value * 100)}%</span></div>
      <div role="progressbar" aria-label={label} aria-valuenow={Math.round(value * 100)} aria-valuemin={0} aria-valuemax={100} className="mt-1.5 h-2 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full bg-brand transition-[width] duration-300" style={{ width: `${value * 100}%` }} /></div>
    </div>
  );
}

/** items: [[label, value, level?]] */
export function Figures({ items }) {
  return (
    <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-line sm:grid-cols-3">
      {items.map(([label, value, level]) => {
        const Icon = level && value > 0 && LEVELS[level].icon;
        return (
          <div key={label} className="flex flex-col-reverse bg-surface px-4 py-3">
            <dt className="flex items-center gap-1.5 text-muted">{Icon && <Icon size={15} className={LEVELS[level].color} aria-hidden />}{label}</dt>
            <dd className="text-xl font-bold tabular-nums">{value}</dd>
          </div>
        );
      })}
    </dl>
  );
}

export function Block({ title, hint, children }) {
  return <section><h3 className="text-[0.9375rem] font-bold">{title}</h3>{hint && <p className="text-muted">{hint}</p>}<div className="mt-3">{children}</div></section>;
}
