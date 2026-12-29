import { COLLECTIONS } from '../src/utils/constants.js';

/** A record as the app knows it. Every collection adds its own fields. */
export type Row = { id: string } & Record<string, unknown>;
export type Data = Record<string, Row[]>;
export interface Op { type: 'create' | 'update' | 'remove'; collection: string; id: string; record?: Row | undefined; rev?: number | undefined }

/**
 * required: the record cannot exist without the target. cascade: it is deleted along with the target. A target that is
 * required but does not cascade, such as the role of a person, cannot be deleted while it is in use.
 */
interface Link { field: string; column: string; to: string; required?: boolean; cascade?: boolean }
interface Table {
  table: string;
  /** A list inside the record that is kept in a table of its own. */
  list?: { field: string; table: string };
  /** The foreign keys. A link that is not required is emptied when its target is deleted. */
  links?: Link[];
}

const project: Link = { field: 'projectId', column: 'project_id', to: 'projects', required: true, cascade: true };
const person = (field: string, column: string): Link => ({ field, column, to: 'users' });

/** Where each collection is stored. The order matters: a record comes after everything it links to. */
export const TABLES: Record<string, Table> = {
  meta: { table: 'app_meta' },
  roles: { table: 'roles' },
  users: { table: 'users', links: [{ field: 'role', column: 'role', to: 'roles', required: true }] },
  projects: { table: 'projects', links: [{ ...person('leadId', 'lead_id'), required: true }] },
  suites: { table: 'suites', links: [project, person('ownerId', 'owner_id')] },
  testCases: { table: 'test_cases', list: { field: 'steps', table: 'test_case_steps' }, links: [project, { field: 'suiteId', column: 'suite_id', to: 'suites' }, person('assignedTo', 'assigned_to')] },
  versions: { table: 'test_case_versions', links: [{ field: 'caseId', column: 'case_id', to: 'testCases', required: true, cascade: true }] },
  cycles: { table: 'test_cycles', links: [project] },
  runs: {
    table: 'test_runs', list: { field: 'history', table: 'test_results' },
    links: [project, { field: 'cycleId', column: 'cycle_id', to: 'cycles', required: true, cascade: true }, { field: 'caseId', column: 'case_id', to: 'testCases', required: true, cascade: true }, person('assignedTo', 'assigned_to')],
  },
  defects: {
    table: 'defects', list: { field: 'history', table: 'defect_history' },
    links: [project, { field: 'caseId', column: 'case_id', to: 'testCases' }, { field: 'runId', column: 'run_id', to: 'runs' }, { field: 'duplicateOf', column: 'duplicate_of', to: 'defects' }, person('assignedTo', 'assigned_to')],
  },
  comments: { table: 'comments', links: [{ ...person('userId', 'user_id'), required: true }] },
  sharedSteps: { table: 'shared_steps' },
  templates: { table: 'templates' },
  notifications: { table: 'notifications', links: [{ ...person('userId', 'user_id'), required: true }] },
  activity: { table: 'activity' },
  imports: { table: 'imports', links: [project] },
  importMappings: { table: 'import_mappings' },
};

export const isCollection = (name: unknown): name is string => typeof name === 'string' && Object.hasOwn(TABLES, name);
export const tableOf = (collection: string): Table => {
  const table = TABLES[collection];
  if (!table) throw new Error(`${collection} has no table.`);
  return table;
};

// A collection added to the app without a table would lose its records silently.
const missing = COLLECTIONS.filter((c: string) => !isCollection(c));
if (missing.length) throw new Error(`Add a migration and an entry in server/schema.ts for: ${missing.join(', ')}`);
