import { useEffect, useRef, useState } from 'react';
import { AuthForm, AuthShell, PasswordField } from '../../components/auth/AuthShell';
import { Button } from '../../components/common/Button';
import { TextField } from '../../components/common/Fields';
import { signIn, signOut } from '../../context/sessionStore';
import { useForm } from '../../hooks/useApp';
import { email, required } from '../../utils/validate';

const RULES = { email, password: required('your password') };

function SignInPage({ title, description, address = '', children }) {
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
  const filledIn = (field) => (RULES[field](values[field]) ? 'Not Executed' : 'Pass');
  const test = {
    name: 'A person can sign in',
    steps: [
      { action: 'Open TestDeck', expected: 'The sign-in page opens', status: 'Pass' },
      { action: 'Enter your email', expected: 'The address is complete', status: filledIn('email') },
      { action: 'Enter your password', expected: 'The password is filled in', status: filledIn('password') },
      { action: 'Select Sign in', expected: 'Your workspace opens', status: busy ? 'In Progress' : error ? 'Fail' : 'Not Executed' },
    ],
  };
  return (
    <AuthShell {...{ title, description, test }}>
      <AuthForm onSubmit={submit} error={error}>
        <>
          <TextField label="Email" type="email" required autoComplete="username" autoFocus={!address} {...bind('email')} />
          <PasswordField label="Password" autoComplete="current-password" autoFocus={!!address} {...bind('password')} />
        </>
        <>
          <Button variant="primary" type="submit" busy={busy} className="!h-11 w-full">Sign in</Button>
          <p className="text-muted">Forgot your password, or no account yet? Ask a TestDeck admin. They can give you a temporary password under User Management.</p>
        </>
      </AuthForm>
      {children}
    </AuthShell>
  );
}

export const SignIn = () => <SignInPage title="Sign in" description="Use the email and password of your TestDeck account." />;

/** Covers the app when the session ends, so whatever was typed is still there afterwards. */
export function SignInAgain({ address }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    el.showModal();
    el.querySelector('input[type="password"]').focus(); // the email is filled in, but showModal() goes to the first field
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref} aria-label="Sign in again" onCancel={(e) => e.preventDefault()} onClose={() => ref.current?.showModal()}
      className="m-0 h-dvh max-h-none w-screen max-w-none overflow-y-auto border-0 bg-page p-0 text-ink"
    >
      <SignInPage title="Sign in again" description="Your session has ended. What you were working on is still open." address={address}>
        <button type="button" className="link mt-4" onClick={signOut}>Use another account</button>
      </SignInPage>
    </dialog>
  );
}
