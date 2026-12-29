import { useCallback, useEffect, useState } from 'react';
import { KeyRound, Pencil, UserPlus, Users as UsersIcon } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { Button, IconButton } from '../../components/common/Button';
import { DataTable } from '../../components/common/DataTable';
import { EmptyState } from '../../components/common/Feedback';
import { CheckList, Select, SelectField, TextField } from '../../components/common/Fields';
import { FormModal } from '../../components/common/Overlay';
import { PageHeader, SEARCH, SearchInput, Tabs, Toolbar } from '../../components/common/Page';
import { Avatar, Tag } from '../../components/common/Status';
import { PermissionMatrix } from '../../components/users/PermissionMatrix';
import { SignInLog } from '../../components/users/SignInLog';
import { TemporaryPassword } from '../../components/users/TemporaryPassword';
import { useData } from '../../context/dataStore';
import { listAccounts, SIGN_IN } from '../../context/sessionStore';
import { useAction, useCan, useCurrentUser, useForm, useRoles } from '../../hooks/useApp';
import { saveUser } from '../../services/users';
import { mayGiveRole, roleSeesAllProjects } from '../../utils/access';
import { formatDate, timeAgo } from '../../utils/format';
import { email, required } from '../../utils/validate';

function UserForm({ user, onClose, onAdded }) {
  const projects = useData((s) => s.projects);
  const roles = useRoles();
  const me = useCurrentUser();
  const { values, set, bind, check } = useForm(() => ({
    name: user?.name || '', email: user?.email || '', role: user?.role || 'QA Engineer', status: user?.status || 'Active',
    projectIds: user ? projects.filter((p) => p.memberIds.includes(user.id)).map((p) => p.id) : [],
  }), { name: required('a name'), email });
  const [run, busy] = useAction();
  const submit = async () => {
    if (!check()) return;
    const saved = await run(() => saveUser(user?.id, { ...values, name: values.name.trim(), email: values.email.trim() }), (u) => (user ? `${u.name} saved` : `${u.name} added`));
    if (!saved) return;
    onClose();
    if (!user) onAdded(saved);
  };
  return (
    <FormModal title={user ? `Edit ${user.name}` : 'Add user'} submitLabel={user ? 'Save changes' : 'Add user'} busy={busy} onClose={onClose} onSubmit={submit}>
      <div className="grid gap-4">
        <TextField label="Full name" required {...bind('name')} />
        <TextField label="Email" type="email" required {...bind('email')} />
        <SelectField label="Role" options={roles.map((r) => r.id).filter((r) => mayGiveRole(roles, me, r) || user?.role === r)} {...bind('role')} />
        <SelectField label="Account status" options={['Active', 'Inactive']} hint="Inactive users keep their history but cannot use the app or be given work." {...bind('status')} />
        <CheckList
          label="Projects" value={values.projectIds} onChange={(v) => set('projectIds', v)} options={projects.map((p) => ({ value: p.id, label: p.name, note: p.leadId === user?.id ? 'Lead' : '', disabled: p.leadId === user?.id }))}
          hint={roleSeesAllProjects(roles.find((r) => r.id === values.role)) ? `${values.role}s can open every project. Membership decides where they can be given work.` : 'This person only sees the projects chosen here.'}
        />
      </div>
    </FormModal>
  );
}

/** How each person signs in: Map of user ID to { temporary, expired, lastSignIn }. Null until it is known. */
function useAccounts(wanted) {
  const [accounts, setAccounts] = useState(null);
  const load = useCallback(() => { if (wanted) listAccounts().then((list) => setAccounts(new Map(list.map((a) => [a.userId, a]))), () => {}); }, [wanted]);
  useEffect(load, [load]);
  return [accounts, load];
}

function SignInState({ account, active }) {
  if (!active) return <span className="text-muted">Turned off</span>;
  if (!account) return <span className="font-medium text-fail">No password yet</span>;
  if (account.temporary) return <span className="text-muted">{account.expired ? 'Temporary password expired' : 'Temporary password'}</span>;
  return account.lastSignIn ? timeAgo(account.lastSignIn) : <span className="text-muted">Never</span>;
}

export default function Users() {
  const users = useData((s) => s.users);
  const projects = useData((s) => s.projects);
  const manage = useCan()('users.manage');
  const me = useCurrentUser();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') || 'users';
  const [q, setQ] = useState('');
  const [role, setRole] = useState('');
  const [editing, setEditing] = useState(null);
  const [granting, setGranting] = useState(null);
  const roles = useRoles();
  const showAccounts = SIGN_IN && manage;
  const [accounts, loadAccounts] = useAccounts(showAccounts);
  const count = (id) => projects.filter((p) => p.memberIds.includes(id)).length;
  const rows = users.filter((u) => `${u.name} ${u.email}`.toLowerCase().includes(q.toLowerCase()) && (!role || u.role === role));
  const mayEdit = (u) => manage && mayGiveRole(roles, me, u.role);
  const columns = [
    { key: 'name', label: 'Name', className: 'min-w-56', render: (u) => <span className="flex items-center gap-3"><Avatar name={u.name} size="size-8 text-xs" /><span><span className="font-semibold">{u.name}</span><span className="block text-muted">{u.email}</span></span></span> },
    { key: 'role', label: 'Role', sort: (u) => roles.findIndex((r) => r.id === u.role), className: 'whitespace-nowrap' },
    { key: 'projects', label: 'Projects', align: 'right', sort: (u) => count(u.id), render: (u) => count(u.id) },
    { key: 'status', label: 'Status', render: (u) => <Tag>{u.status}</Tag> },
    ...(showAccounts && accounts ? [{ key: 'signIn', label: 'Last sign-in', className: 'whitespace-nowrap', sort: (u) => accounts.get(u.id)?.lastSignIn || '', render: (u) => <SignInState account={accounts.get(u.id)} active={u.status === 'Active'} /> }] : []),
    { key: 'createdAt', label: 'Added', className: 'whitespace-nowrap', render: (u) => formatDate(u.createdAt) },
    { key: 'actions', label: 'Actions', sort: false, align: 'right', className: 'whitespace-nowrap', render: (u) => mayEdit(u) && <>{showAccounts && u.id !== me.id && u.status === 'Active' && <IconButton icon={KeyRound} label={`Give ${u.name} a temporary password`} onClick={() => setGranting(u)} />}<IconButton icon={Pencil} label={`Edit ${u.name}`} onClick={() => setEditing(u)} /></> },
  ];
  return (
    <>
      <PageHeader title="User management" description="Who can use TestDeck, and what each role may do." actions={manage && <Button variant="primary" icon={UserPlus} onClick={() => setEditing('new')}>Add user</Button>} />
      <div className="panel overflow-hidden">
        <Tabs className="px-5" value={tab} onChange={(t) => setParams(t === 'users' ? {} : { tab: t })} tabs={[{ id: 'users', label: 'Users', count: users.length }, { id: 'permissions', label: 'Roles and permissions' }, ...(showAccounts ? [{ id: 'sign-ins', label: 'Sign-in log' }] : [])]} />
        {tab === 'permissions' && <PermissionMatrix />}
        {tab === 'sign-ins' && showAccounts && <SignInLog />}
        {!['permissions', 'sign-ins'].includes(tab) && (
          <>
            <Toolbar><SearchInput value={q} onChange={setQ} placeholder="Search users" className={SEARCH} /><Select aria-label="Role" className="!w-auto" value={role} onChange={setRole} options={roles.map((r) => r.id)} placeholder="Any role" /></Toolbar>
            <DataTable caption="Users" rows={rows} columns={columns} empty={<EmptyState icon={UsersIcon} title="No users match" action={<Button onClick={() => { setQ(''); setRole(''); }}>Clear filters</Button>} />} />
          </>
        )}
      </div>
      {editing && <UserForm user={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onAdded={(u) => { if (showAccounts) setGranting(u); }} />}
      {granting && <TemporaryPassword user={granting} account={accounts?.get(granting.id)} onDone={loadAccounts} onClose={() => setGranting(null)} />}
    </>
  );
}
