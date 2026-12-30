import { useEffect, useState } from 'react';
import { CircleCheck } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { AuthForm, AuthShell } from '../../components/auth/AuthShell';
import { Button } from '../../components/common/Button';
import { Avatar } from '../../components/common/Status';
import { useData } from '../../context/dataStore';
import { useUi } from '../../context/uiStore';

/** For `npm run dev`, where nobody has a password: asks who uses TestDeck next. With the server, people sign in with SignIn.jsx instead. */
export default function Login() {
  const navigate = useNavigate();
  const users = useData((s) => s.users).filter((u) => u.status === 'Active');
  const { userId: last, logOut, setUserId } = useUi();
  const [userId, setChosen] = useState(() => (users.find((u) => u.id === last) || users[0])?.id || '');
  const chosen = users.find((u) => u.id === userId);
  useEffect(() => { logOut(); }, [logOut]);
  const submit = () => { setUserId(userId); navigate('/', { replace: true }); };
  const test = {
    name: 'A user can log in',
    steps: [
      { action: 'Open TestDeck', expected: 'The login page opens', status: 'Pass' },
      { action: 'Choose a user', expected: chosen ? `${chosen.name} is selected` : 'A user is selected', status: chosen ? 'Pass' : 'Not Executed' },
      { action: 'Select Log in', expected: 'The dashboard opens', status: 'Not Executed' },
    ],
  };
  return (
    <AuthShell title="Log in" description="Choose who is using TestDeck." test={test}>
      <AuthForm onSubmit={submit}>
        <fieldset className="min-w-0">
          <legend className="sr-only">User</legend>
          <div className="-m-1 max-h-84 space-y-2 overflow-y-auto p-1">
            {users.map((u) => {
              const on = u.id === userId;
              return (
                <label key={u.id} className={`relative flex cursor-pointer items-center gap-3 rounded-xl border p-3 transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand ${on ? '!border-brand bg-tint' : '!border-line-strong hover:bg-sunken'}`}>
                  <input type="radio" name="user" value={u.id} checked={on} autoFocus={on} onChange={() => setChosen(u.id)} className="sr-only" />
                  <Avatar name={u.name} size="size-10 text-sm" />
                  <span className="min-w-0 flex-1 leading-tight"><span className="block truncate font-semibold">{u.name}</span><span className="mt-0.5 block truncate text-muted">{u.email}</span></span>
                  {on ? <CircleCheck size={20} className="shrink-0 text-brand" aria-hidden /> : <span className="shrink-0 text-xs text-muted">{u.role}</span>}
                </label>
              );
            })}
          </div>
        </fieldset>
        <>
          <Button variant="primary" type="submit" disabled={!chosen} className="!h-11 w-full">Log in</Button>
          <p className="text-muted">No password is needed, because the data is only in this browser.</p>
        </>
      </AuthForm>
    </AuthShell>
  );
}
