import { useEffect } from 'react';
import { ChevronRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { AuthShell } from '../../components/auth/AuthShell';
import { Avatar } from '../../components/common/Status';
import { useData } from '../../context/dataStore';
import { useUi } from '../../context/uiStore';

/** For `npm run dev`, where nobody has a password: asks who uses TestDeck next. With the server, people sign in instead. */
export default function LoggedOut() {
  const navigate = useNavigate();
  const users = useData((s) => s.users);
  const logOut = useUi((s) => s.logOut);
  const setUserId = useUi((s) => s.setUserId);
  useEffect(() => { logOut(); }, [logOut]);
  return (
    <AuthShell title="You are logged out" description="Choose who is using TestDeck. No password is needed, because the data is only in this browser.">
      <ul className="max-h-96 divide-y divide-line overflow-y-auto rounded-xl border">
        {users.filter((u) => u.status === 'Active').map((u) => (
          <li key={u.id}>
            <button type="button" className="flex w-full items-center gap-3 px-4 py-3 text-left -outline-offset-2 transition-colors hover:bg-sunken" onClick={() => { setUserId(u.id); navigate('/', { replace: true }); }}>
              <Avatar name={u.name} size="size-9 text-xs" />
              <span className="min-w-0 flex-1 leading-tight font-semibold break-words">{u.name}<span className="mt-0.5 block text-xs font-normal text-muted">{u.role}</span></span>
              <ChevronRight size={16} className="shrink-0 text-muted" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
    </AuthShell>
  );
}
