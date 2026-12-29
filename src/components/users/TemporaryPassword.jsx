import { useState } from 'react';
import { Copy } from 'lucide-react';
import { newTemporaryPassword } from '../../context/sessionStore';
import { toast } from '../../context/uiStore';
import { useAction } from '../../hooks/useApp';
import { Button } from '../common/Button';
import { ConfirmDialog, Modal } from '../common/Overlay';

/** Gives a person a password to sign in with once. account: how they sign in now, or undefined. */
export function TemporaryPassword({ user, account, onDone, onClose }) {
  const [given, setGiven] = useState(null); // { password, days }
  const [run, busy] = useAction();
  const create = async () => {
    const answer = await run(() => newTemporaryPassword(user.id));
    if (answer) { setGiven(answer); onDone(); }
  };
  const copy = () => navigator.clipboard.writeText(given.password).then(() => toast('Password copied'), () => toast('Select the password and copy it by hand.', 'error'));
  if (!given) {
    return (
      <ConfirmDialog danger={false} title={`Give ${user.name} a temporary password?`} confirmLabel="Create password" busy={busy} onClose={onClose} onConfirm={create}>
        <p>{account ? 'Their current password stops working, and they are signed out everywhere.' : `${user.name} cannot sign in yet. With this password they can.`} They choose their own password when they first use it.</p>
      </ConfirmDialog>
    );
  }
  return (
    <Modal size="sm" title={`Password for ${user.name}`} onClose={onClose} dismissable={false} footer={<Button variant="primary" onClick={onClose}>Done</Button>}>
      <p>Give this to {user.name} in person or in a private message. They sign in with {user.email}.</p>
      <div className="my-4 flex items-center gap-2 rounded-lg border bg-sunken p-3">
        <code data-password className="min-w-0 flex-1 text-base font-semibold break-all select-all">{given.password}</code>
        <Button icon={Copy} onClick={copy}>Copy</Button>
      </div>
      <p className="text-muted">It is shown only now, works for {given.days} days, and has to be changed at the first sign-in.</p>
    </Modal>
  );
}
