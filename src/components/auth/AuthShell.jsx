import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { useTitle } from '../../hooks/useApp';
import { Field } from '../common/Fields';
import { TestRun } from './TestRun';

/** The page around sign-in, first start and changing a temporary password. test: { name, steps } shows the form next to a test case that runs along. */
export function AuthShell({ title, description, wide, test, children }) {
  useTitle(title);
  const logo = <p className="flex items-center gap-2.5 text-lg font-bold tracking-tight"><img src="/favicon.svg" alt="" className="size-8" />TestDeck</p>;
  if (test) {
    return (
      <main className="grid min-h-dvh bg-surface lg:grid-cols-2">
        <div className="mx-auto flex w-full max-w-sm flex-col px-4 py-8 sm:px-0 lg:py-10">
          {logo}
          <section className="my-auto py-10">
            <h1 className="text-[2rem] leading-10 font-bold">{title}</h1>
            {description && <p className="mt-1.5 text-[0.9375rem] text-muted">{description}</p>}
            <div className="mt-7">{children}</div>
          </section>
        </div>
        <TestRun {...test} />
      </main>
    );
  }
  return (
    <main className="grid min-h-dvh place-items-center px-4 py-10">
      <div className={`w-full ${wide ? 'max-w-2xl' : 'max-w-md'}`}>
        {logo}
        <section className="panel mt-6 p-6 sm:p-8">
          <h1 className="text-[1.375rem] leading-8 font-bold">{title}</h1>
          {description && <p className="mt-1 text-muted">{description}</p>}
          <div className="mt-6">{children}</div>
        </section>
      </div>
    </main>
  );
}

/** A form that submits with Enter and shows what went wrong above its button. */
export function AuthForm({ onSubmit, error, children }) {
  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); onSubmit(); }}>
      <div className="grid gap-4">
        {children[0]}
        {error && <p role="alert" className="rounded-lg border !border-fail/40 bg-fail/8 px-3 py-2 font-medium text-fail">{error}</p>}
        {children[1]}
      </div>
    </form>
  );
}

export function PasswordField({ label, value, onChange, error, hint, autoComplete, autoFocus, id = `password-${label.toLowerCase().replaceAll(' ', '-')}` }) {
  const [shown, setShown] = useState(false);
  const Icon = shown ? EyeOff : Eye;
  return (
    <Field {...{ label, error, hint, id }} required>
      <div className="relative">
        <input
          id={id} className="input !pr-10" type={shown ? 'text' : 'password'} value={value} autoComplete={autoComplete} autoFocus={autoFocus} spellCheck={false}
          aria-invalid={!!error} aria-required aria-describedby={error || hint ? `${id}-note` : undefined} onChange={(e) => onChange(e.target.value)}
        />
        <button type="button" aria-label={shown ? 'Hide password' : 'Show password'} aria-pressed={shown} onClick={() => setShown(!shown)} className="absolute inset-y-0 right-0 grid w-10 place-items-center text-muted hover:text-ink"><Icon size={16} aria-hidden /></button>
      </div>
    </Field>
  );
}

export const PASSWORD_HINT = 'At least 10 characters. A few words in a row work well.';
/** The server checks more, such as easy words. These are the checks that need no request. */
export const newPassword = (value) => ((value || '').length < 10 ? 'Use at least 10 characters' : undefined);
export const samePassword = (value, values) => (value === values.password ? undefined : 'The two passwords are different');
