import { mutate } from '../context/dataStore';

export const saveProject = (id, values) => mutate('projects.manage', (tx) => {
  // The lead always needs access, so they are always a member.
  const data = { ...values, memberIds: [...new Set([...values.memberIds, values.leadId])], updatedAt: tx.now };
  const before = id ? tx.get('projects', id) : null;
  const project = id ? tx.update('projects', id, data) : tx.create('projects', { ...data, createdAt: tx.now });
  tx.log(id ? 'updated' : 'created', 'project', project);
  project.memberIds.filter((u) => !before?.memberIds.includes(u)).forEach((u) =>
    tx.notify(u, 'project', `You joined ${project.name}`, 'You can now see its suites, cases and cycles.', `/projects/${project.id}`));
  return project;
});

/** Deletes the project and everything that belongs to it. */
export const deleteProject = (id) => mutate('projects.manage', (tx, state) => {
  tx.log('deleted', 'project', tx.get('projects', id));
  const owned = (r) => r.projectId === id;
  const gone = new Set([...state.testCases, ...state.defects].filter(owned).map((r) => r.id));
  tx.removeWhere('comments', (c) => gone.has(c.entityId));
  tx.removeWhere('versions', (v) => gone.has(v.caseId));
  ['suites', 'testCases', 'cycles', 'runs', 'defects', 'imports'].forEach((c) => tx.removeWhere(c, owned));
  tx.remove('projects', id);
});
