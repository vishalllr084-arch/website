import { mutate } from '../context/dataStore';
import { mayGiveRole } from '../utils/access';
import { ROLES } from '../utils/constants';

/** projectIds is stored on the projects, as membership. */
export const saveUser = (id, { projectIds, ...values }) => mutate('users.manage', (tx, state) => {
  const before = id ? tx.get('users', id) : null;
  if ([values.role, before?.role].some((r) => r && !mayGiveRole(state.roles, tx.user, r))) throw new Error('Only an admin can add or change people who may do more than you.');
  if (state.users.some((u) => u.id !== id && u.email.toLowerCase() === values.email.toLowerCase())) throw new Error('Another user already has this email address.');
  const losesAdmin = before?.role === 'Admin' && before.status === 'Active' && (values.role !== 'Admin' || values.status !== 'Active');
  if (losesAdmin && state.users.filter((u) => u.role === 'Admin' && u.status === 'Active').length === 1) {
    throw new Error('This is the only active admin. Make someone else an admin first.');
  }
  const user = id ? tx.update('users', id, values) : tx.create('users', { ...values, createdAt: tx.now });
  state.projects.forEach((p) => {
    const member = p.memberIds.includes(user.id);
    const wanted = projectIds.includes(p.id) || p.leadId === user.id;
    if (member !== wanted) tx.update('projects', p.id, { memberIds: wanted ? [...p.memberIds, user.id] : p.memberIds.filter((m) => m !== user.id) });
  });
  tx.log(id ? 'updated' : 'created', 'user', user, user.role);
  return user;
});

export const setRolePermission = (roleId, permission, allowed) => mutate('settings.manage', (tx) => {
  if (roleId === 'Admin') throw new Error('Admins always have every permission.');
  const role = tx.get('roles', roleId);
  tx.update('roles', roleId, { permissions: allowed ? [...role.permissions, permission] : role.permissions.filter((p) => p !== permission) });
  tx.log('updated', 'role', { id: roleId, name: roleId }, `${allowed ? 'Allowed' : 'Removed'} ${permission}`);
});

/** Whether people with this role open every project, or only the ones they are a member of. */
export const setRoleAllProjects = (roleId, allProjects) => mutate('settings.manage', (tx) => {
  if (roleId === 'Admin') throw new Error('Admins always see every project.');
  tx.update('roles', roleId, { allProjects });
  tx.log('updated', 'role', { id: roleId, name: roleId }, allProjects ? 'Opens every project' : 'Opens only their own projects');
});

/** The name of a role is also its ID, because users refer to it. */
export const createRole = ({ name, permissions, allProjects }) => mutate('settings.manage', (tx, state) => {
  if (state.roles.some((r) => r.id.toLowerCase() === name.toLowerCase())) throw new Error('This role already exists.');
  const role = tx.create('roles', { id: name, permissions: [...permissions], allProjects });
  tx.log('created', 'role', role);
  return role;
});

export const deleteRole = (roleId) => mutate('settings.manage', (tx, state) => {
  if (ROLES.includes(roleId)) throw new Error('This role is built in and cannot be deleted.');
  const people = state.users.filter((u) => u.role === roleId);
  if (people.length) throw new Error(`${people.map((u) => u.name).slice(0, 3).join(', ')}${people.length > 3 ? ' and others' : ''} still ${people.length === 1 ? 'has' : 'have'} this role. Give them another one first.`);
  tx.log('deleted', 'role', { id: roleId, name: roleId });
  tx.remove('roles', roleId);
});
