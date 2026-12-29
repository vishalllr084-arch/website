import { useEffect, useState } from 'react';
import { KeyRound, LogOut } from 'lucide-react';
import { changePassword, listSessions, signOutElsewhere } from '../../context/sessionStore';
import { useAction, useForm } from '../../hooks/useApp';
import { describeBrowser, timeAgo } from '../../utils/format';
import { required } from '../../utils/validate';
import { newPassword, PASSWORD_HINT, PasswordField, samePassword } from '../auth/AuthShell';
import { Button } from '../common/Button';
import { FormModal } from '../common/Overlay';
import { Panel } from '../common/Page';

const RULES = { current: required('your current password'), password: newPassword, repeat: samePassword };

function PasswordForm({ onDone, onClose }) {
  const { values, bind, check } = useForm({ current: '', password: '', repeat: '' }, RULES);
  const [run, busy] = useAction();
  const submit = async () => { if (check() && await run(() => changePassword(values.current, values.password), 'Password changed')) { onDone(); onClose(); } };
  return (
    <FormModal title="Change password" submitLabel="Change password" busy={busy} onClose={onClose} onSubmit={submit}>
      <div className="grid gap-4">
        <PasswordField label="Current password" autoComplete="current-password" autoFocus {...bind('current')} />
        <PasswordField label="New password" autoComplete="new-password" hint={PASSWORD_HINT} {...bind('password')} />
        <PasswordField label="Repeat new password" autoComplete="new-password" {...bind('repeat')} />
        <p className="text-muted">You stay signed in here. Other devices have to sign in again.</p>
      </div>
    </FormModal>
  );
}

/** Your password and where you are signed in. */
export function AccountSecurity() {
  const [sessions, setSessions] = useState(null);
  const [changing, setChanging] = useState(false);
  const [run, busy] = useAction();
  const load = () => listSessions().then(setSessions, () => setSessions([]));
  useEffect(() => { load(); }, []);
  const others = (sessions || []).filter((s) => !s.current);
  return (
    <Panel title="Password and devices" actions={<Button icon={KeyRound} onClick={() => setChanging(true)}>Change password</Button>}>
      <ul className="divide-y divide-line">
        {(sessions || []).map((s) => (
          <li key={s.id} className="flex items-center justify-between gap-3 py-2.5"><span className="font-medium">{describeBrowser(s.userAgent)}</span><span className="text-muted">{s.current ? 'This device' : `Used ${timeAgo(s.lastSeenAt)}`}</span></li>
        ))}
      </ul>
      {others.length > 0 && <Button className="mt-3" icon={LogOut} busy={busy} onClick={() => run(() => signOutElsewhere().then(load), 'Signed out everywhere else')}>Sign out other devices</Button>}
      {changing && <PasswordForm onDone={load} onClose={() => setChanging(false)} />}
    </Panel>
  );
}
