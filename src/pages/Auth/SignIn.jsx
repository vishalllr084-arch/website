import { useEffect, useRef, useState } from 'react';
import { AuthForm, AuthShell, PasswordField } from '../../components/auth/AuthShell';
import { Button } from '../../components/common/Button';
import { TextField } from '../../components/common/Fields';
import { signIn, signOut } from '../../context/sessionStore';
import { useForm } from '../../hooks/useApp';
import { email, required } from '../../utils/validate';

const RULES = { email, password: required('your password') };

function SignInForm({ address = '' }) {
  const { values, set, bind, check } = useForm({ email: address, password: '' }, RULES);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setError('');
    if (!check()) return;
    setBusy(true);
    try {
      await signIn(values.email.trim(), values.password);
    } catch (e) {
      setError(e.message);
      set('password', '');
      setBusy(false);
    }
  };
  return (
    <AuthForm onSubmit={submit} error={error}>
      <>
        <TextField label="Email" type="email" required autoComplete="username" autoFocus={!address} {...bind('email')} />
        <PasswordField label="Password" autoComplete="current-password" autoFocus={!!address} {...bind('password')} />
      </>
      <>
        <Button variant="primary" type="submit" busy={busy} className="w-full">Sign in</Button>
        <p className="text-muted">Forgot your password, or no account yet? Ask a TestDeck admin. They can give you a temporary password under User Management.</p>
      </>
    </AuthForm>
  );
}

export const SignIn = () => <AuthShell title="Sign in"><SignInForm /></AuthShell>;

/** Covers the app when the session ends, so whatever was typed is still there afterwards. */
export function SignInAgain({ address }) {
  const ref = useRef(null);
  useEffect(() => { const el = ref.current; el.showModal(); return () => el.close(); }, []);
  return (
    <dialog
      ref={ref} aria-label="Sign in again" onCancel={(e) => e.preventDefault()} onClose={() => ref.current?.showModal()}
      className="m-0 h-dvh max-h-none w-screen max-w-none overflow-y-auto border-0 bg-page p-0 text-ink"
    >
      <AuthShell title="Sign in again" description="Your session has ended. What you were working on is still open.">
        <SignInForm address={address} />
        <button type="button" className="link mt-4" onClick={signOut}>Use another account</button>
      </AuthShell>
    </dialog>
  );
}
