import { ALL_PROJECT_ROLES } from './constants.js';

/** Who may do what. The app uses this to show the right buttons; the server uses it to decide. */

const roleOf = (roles, user) => roles.find((r) => r.id === user?.role);

export const hasPermission = (roles, user, permission) => user?.role === 'Admin' || !!roleOf(roles, user)?.permissions.includes(permission);

/** Roles saved before allProjects existed do not have it, so the built-in list decides for them. */
export const roleSeesAllProjects = (role) => role?.id === 'Admin' || (role?.allProjects ?? ALL_PROJECT_ROLES.includes(role?.id));
export const seesAllProjects = (roles, user) => user?.role === 'Admin' || (!!roleOf(roles, user) && roleSeesAllProjects(roleOf(roles, user)));

/** Nobody can hand out, or change a person with, a role that may do more than their own. */
export function mayGiveRole(roles, user, roleId) {
  if (user?.role === 'Admin') return true;
  const role = roles.find((r) => r.id === roleId);
  return !!role && roleId !== 'Admin' && role.permissions.every((p) => hasPermission(roles, user, p)) && (!roleSeesAllProjects(role) || seesAllProjects(roles, user));
}
