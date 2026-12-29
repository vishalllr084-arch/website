import { useState } from 'react';
import { AuthForm, AuthShell, newPassword, PASSWORD_HINT, PasswordField, samePassword } from '../../components/auth/AuthShell';
import { Button } from '../../components/common/Button';
import { changePassword, signOut, useSession } from '../../context/sessionStore';
import { useForm } from '../../hooks/useApp';
import { required } from '../../utils/validate';

const RULES = { current: required('the temporary password'), password: newPassword, repeat: samePassword };

/** Shown after signing in with a temporary password. */
export function ChangePassword() {
  const { values, bind, check } = useForm({ current: '', password: '', repeat: '' }, RULES);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setError('');
    if (!check()) return;
    setBusy(true);
    try {
      await changePassword(values.current, values.password);
      await useSession.getState().check();
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  };
  return (
    <AuthShell title="Choose your password" description="You signed in with a temporary password. Choose one that only you know.">
      <AuthForm onSubmit={submit} error={error}>
        <>
          <PasswordField label="Temporary password" autoComplete="current-password" autoFocus {...bind('current')} />
          <PasswordField label="New password" autoComplete="new-password" hint={PASSWORD_HINT} {...bind('password')} />
          <PasswordField label="Repeat new password" autoComplete="new-password" {...bind('repeat')} />
        </>
        <>
          <Button variant="primary" type="submit" busy={busy} className="w-full">Save and continue</Button>
          <button type="button" className="link" onClick={signOut}>Sign out</button>
        </>
      </AuthForm>
    </AuthShell>
  );
}
