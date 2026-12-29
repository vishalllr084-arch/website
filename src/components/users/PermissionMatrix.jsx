import { Fragment, useState } from 'react';
import { LockKeyhole, Plus, Trash2 } from 'lucide-react';
import { useData } from '../../context/dataStore';
import { useAction, useCan, useCurrentUser, useForm, useRoles } from '../../hooks/useApp';
import { createRole, deleteRole, setRoleAllProjects, setRolePermission } from '../../services/users';
import { hasPermission, roleSeesAllProjects, seesAllProjects } from '../../utils/access';
import { PERMISSIONS, ROLE_PRESETS, ROLES } from '../../utils/constants';
import { plural } from '../../utils/format';
import { groupBy } from '../../utils/metrics';
import { Button, IconButton } from '../common/Button';
import { SelectField, TextField } from '../common/Fields';
import { ConfirmDialog, FormModal } from '../common/Overlay';

const GROUPS = [...groupBy(PERMISSIONS, (p) => p.group)];
// The first column stays in view while the roles scroll on small screens.
const FIRST = 'sticky left-0 z-10 bg-inherit pr-3 pl-5';

function RoleForm({ onClose }) {
  const roles = useRoles();
  const starts = [...ROLE_PRESETS.filter((p) => !roles.some((r) => r.id === p.id)), ...roles.filter((r) => r.id !== 'Admin')];
  const { values, set, bind, check } = useForm({ name: '', from: '' }, {
    name: (v) => (!v?.trim() ? 'Enter a name' : roles.some((r) => r.id.toLowerCase() === v.trim().toLowerCase()) ? 'This role already exists' : undefined),
  });
  const [run, busy] = useAction();
  const submit = async () => {
    const from = starts.find((r) => r.id === values.from);
    if (check() && await run(() => createRole({ name: values.name.trim(), permissions: from?.permissions || [], allProjects: !!from && roleSeesAllProjects(from) }), `${values.name.trim()} added`)) onClose();
  };
  return (
    <FormModal title="Add role" submitLabel="Add role" busy={busy} onClose={onClose} onSubmit={submit}>
      <div className="grid gap-4">
        <SelectField
          label="Start with the permissions of" value={values.from} placeholder="No permissions" options={starts.map((r) => r.id)} hint="You can change them afterwards."
          onChange={(v) => { set('from', v); if (!values.name || ROLE_PRESETS.some((p) => p.id === values.name)) set('name', ROLE_PRESETS.some((p) => p.id === v) ? v : ''); }}
        />
        <TextField label="Role name" required maxLength={60} hint="It cannot be changed later." {...bind('name')} />
      </div>
    </FormModal>
  );
}

export function PermissionMatrix() {
  const roles = useRoles();
  const users = useData((s) => s.users);
  const me = useCurrentUser();
  const editable = useCan()('settings.manage');
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState(null);
  const [run, busy] = useAction();
  const people = (role) => users.filter((u) => u.role === role && u.status === 'Active').length;
  const cell = (role, content) => <td key={role.id} className="px-3 py-0"><span className="grid h-full place-items-center">{role.id === 'Admin' ? <LockKeyhole size={16} className="text-muted" role="img" aria-label="Always allowed" /> : content}</span></td>;
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
        <p className="text-muted">{editable ? 'Choose what each role can do. Changes apply immediately. Admins always have every permission.' : 'Only people who can manage settings can change permissions.'}</p>
        {editable && <Button icon={Plus} onClick={() => setAdding(true)}>Add role</Button>}
      </div>
      <div className="overflow-x-auto border-t">
        <table className="w-full table-fixed border-collapse text-left" style={{ minWidth: `${11 + roles.length * 7}rem` }}>
          <colgroup><col className="w-44 sm:w-72" />{roles.map((r) => <col key={r.id} />)}</colgroup>
          <thead>
            <tr className="border-b bg-surface align-top">
              <th className={`${FIRST} py-3 font-semibold text-muted`}>Permission</th>
              {roles.map((r) => (
                <th key={r.id} className="px-3 py-3 text-center font-bold break-words">
                  {r.id}<span className="block text-xs font-normal text-muted">{plural(people(r.id), 'user')}</span>
                  {editable && !ROLES.includes(r.id) && <IconButton icon={Trash2} size={14} className="!size-6" label={`Delete the role ${r.id}`} onClick={() => setRemoving(r.id)} />}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr className="border-b bg-surface hover:bg-sunken">
              <th scope="row" className={`${FIRST} py-3 font-medium`}>Open every project<span className="block font-normal text-muted">Without it, only projects they are a member of</span></th>
              {roles.map((r) => cell(r, <input type="checkbox" aria-label={`${r.id}: Open every project`} disabled={!editable || (!seesAllProjects(roles, me) && !roleSeesAllProjects(r))} checked={roleSeesAllProjects(r)} onChange={(e) => { const all = e.target.checked; run(() => setRoleAllProjects(r.id, all), `${r.id} updated`); }} />))}
            </tr>
            {GROUPS.map(([group, permissions]) => (
              <Fragment key={group}>
                <tr className="border-b bg-sunken"><th scope="colgroup" colSpan={roles.length + 1} className="px-5 py-2 text-[0.8125rem] font-semibold text-muted">{group}</th></tr>
                {permissions.map((p) => (
                  <tr key={p.id} className="border-b bg-surface last:border-b-0 hover:bg-sunken">
                    <th scope="row" className={`${FIRST} py-3 font-medium`}>{p.label}</th>
                    {roles.map((r) => {
                      const on = r.permissions.includes(p.id);
                      return cell(r, <input type="checkbox" aria-label={`${r.id}: ${p.label}`} disabled={!editable || (!on && !hasPermission(roles, me, p.id))} checked={on} onChange={(e) => { const allowed = e.target.checked; run(() => setRolePermission(r.id, p.id, allowed), `${r.id} permissions updated`); }} />);
                    })}
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
      {adding && <RoleForm onClose={() => setAdding(false)} />}
      {removing && <ConfirmDialog title={`Delete the role ${removing}?`} confirmLabel="Delete role" busy={busy} onClose={() => setRemoving(null)} onConfirm={async () => { if (await run(() => deleteRole(removing), `${removing} deleted`)) setRemoving(null); }}>A role can be deleted when nobody has it, including inactive users.</ConfirmDialog>}
    </>
  );
}
