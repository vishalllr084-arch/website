import { useId } from 'react';

const toOption = (o) => (typeof o === 'string' ? { value: o, label: o } : o);

export function Field({ label, error, hint, required, id, children, className = '' }) {
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block font-semibold">
        {label}{required && <span className="text-fail" aria-hidden> *</span>}
      </label>
      {children}
      {error ? <p id={`${id}-note`} className="mt-1 text-fail">{error}</p> : hint && <p id={`${id}-note`} className="mt-1 text-muted">{hint}</p>}
    </div>
  );
}

const aria = (id, { error, hint, required }) => ({ id, 'aria-invalid': !!error, 'aria-required': !!required, 'aria-describedby': error || hint ? `${id}-note` : undefined });

export function TextField({ label, value, onChange, error, hint, required, className, options, ...props }) {
  const id = useId();
  return (
    <Field {...{ label, error, hint, required, id, className }}>
      <input className="input" {...aria(id, { error, hint, required })} value={value} onChange={(e) => onChange(e.target.value)} list={options ? `${id}-list` : undefined} {...props} />
      {options && <datalist id={`${id}-list`}>{options.map((o) => <option key={o} value={o} />)}</datalist>}
    </Field>
  );
}

export function TextArea({ label, value, onChange, error, hint, required, className, rows = 3, ...props }) {
  const id = useId();
  return (
    <Field {...{ label, error, hint, required, id, className }}>
      <textarea className="input" rows={rows} {...aria(id, { error, hint, required })} value={value} onChange={(e) => onChange(e.target.value)} {...props} />
    </Field>
  );
}

export function SelectField({ label, value, onChange, error, hint, required, className, options, placeholder, ...props }) {
  const id = useId();
  return (
    <Field {...{ label, error, hint, required, id, className }}>
      <Select {...aria(id, { error, hint, required })} {...{ value, onChange, options, placeholder }} {...props} />
    </Field>
  );
}

export function Select({ value, onChange, options, placeholder, className = '', ...props }) {
  return (
    <select className={`input ${className}`} value={value ?? ''} onChange={(e) => onChange(e.target.value)} {...props}>
      {placeholder != null && <option value="">{placeholder}</option>}
      {options.map(toOption).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}

/** Choose several options. value is an array. */
export function CheckList({ label, value, onChange, options, error, hint, required, empty = 'Nothing to choose from yet.' }) {
  const list = options.map(toOption);
  const enabled = list.filter((o) => !o.disabled).map((o) => o.value);
  const allOn = enabled.length > 0 && enabled.every((v) => value.includes(v));
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1.5 flex w-full items-center justify-between font-semibold">
        <span>{label}{required && <span className="text-fail" aria-hidden> *</span>}</span>
        {enabled.length > 1 && <button type="button" className="link" onClick={() => onChange(allOn ? value.filter((v) => !enabled.includes(v)) : [...new Set([...value, ...enabled])])}>{allOn ? 'Clear all' : 'Select all'}</button>}
      </legend>
      <div className={`max-h-52 divide-y divide-line overflow-y-auto rounded-lg border bg-surface ${error ? '!border-fail' : 'border-line-strong'}`}>
        {list.map((o) => (
          <label key={o.value} className="flex cursor-pointer items-center gap-3 px-3 py-2 hover:bg-sunken">
            <input type="checkbox" checked={value.includes(o.value)} disabled={o.disabled} onChange={(e) => onChange(e.target.checked ? [...value, o.value] : value.filter((v) => v !== o.value))} />
            <span className="min-w-0 flex-1 truncate">{o.label}</span>
            {o.note && <span className="max-w-1/2 shrink-0 truncate text-muted" title={o.note}>{o.note}</span>}
          </label>
        ))}
        {!list.length && <p className="px-3 py-2 text-muted">{empty}</p>}
      </div>
      {error ? <p className="mt-1 text-fail">{error}</p> : hint && <p className="mt-1 text-muted">{hint}</p>}
    </fieldset>
  );
}
