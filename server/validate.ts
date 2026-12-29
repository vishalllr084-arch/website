import { z } from 'zod';
import { CASE_STATUSES, CYCLE_STATUSES, DEFECT_STATUSES, MAX_FILE_MB, PERMISSIONS, RUN_STATUSES } from '../src/utils/constants.js';
import { HttpError } from './errors.ts';
import { isCollection, type Op, type Row } from './schema.ts';

/** Checks what arrives from outside. Records may have more fields than are listed here; the listed ones must be right. */

const id = z.string().regex(/^[A-Za-z0-9_-]{1,100}$/, 'has an invalid ID');
const line = z.string().trim().min(1).max(500);
const optionalId = z.union([id, z.literal('')]).nullish();
const oneOf = (values: string[]) => z.string().refine((v) => values.includes(v), 'has an unknown value');

// Only embedded files. Anything else could be a link that runs a script when it is opened.
const attachment = z.looseObject({
  id: z.string().max(100), name: z.string().min(1).max(300), type: z.string().max(200),
  dataUrl: z.string().max(Math.ceil(MAX_FILE_MB * 1024 * 1024 * 1.4)).regex(/^data:[^,]{0,300},/, 'is not an attached file'),
});
const attachments = z.array(attachment).max(100).optional();
const step = z.looseObject({ id: z.string().min(1).max(100) });
const byPerson = z.looseObject({ by: id, at: z.string().max(40) });

const RECORDS: Record<string, z.ZodType> = {
  users: z.looseObject({ name: line, email: z.email().max(254), role: line, status: oneOf(['Active', 'Inactive']) }),
  roles: z.looseObject({ permissions: z.array(oneOf(PERMISSIONS.map((p: { id: string }) => p.id))), allProjects: z.boolean().optional() }),
  projects: z.looseObject({ name: line, leadId: id, memberIds: z.array(id), environments: z.array(z.looseObject({})) }),
  suites: z.looseObject({ name: line, projectId: id }),
  testCases: z.looseObject({ name: line, projectId: id, suiteId: optionalId, assignedTo: optionalId, status: oneOf(CASE_STATUSES), steps: z.array(step).max(1000), attachments }),
  versions: z.looseObject({ caseId: id, snapshot: z.looseObject({}) }),
  cycles: z.looseObject({ name: line, projectId: id, status: oneOf(CYCLE_STATUSES) }),
  runs: z.looseObject({ projectId: id, cycleId: id, caseId: id, assignedTo: optionalId, status: oneOf(RUN_STATUSES), stepResults: z.array(z.looseObject({})), history: z.array(byPerson.extend({ status: oneOf(RUN_STATUSES), attachments })) }),
  defects: z.looseObject({ title: line, projectId: id, caseId: optionalId, runId: optionalId, duplicateOf: optionalId, assignedTo: optionalId, status: oneOf(DEFECT_STATUSES), history: z.array(byPerson.extend({ status: oneOf(DEFECT_STATUSES) })), attachments }),
  comments: z.looseObject({ entity: oneOf(['testCase', 'defect']), entityId: id, userId: id, text: z.string().trim().min(1).max(20_000) }),
  notifications: z.looseObject({ userId: id, title: z.string().max(1000), link: z.string().max(1000).regex(/^\/(?!\/)/, 'has an invalid link') }),
  activity: z.looseObject({ userId: id, action: z.string().max(100), entity: z.string().max(100), entityId: z.string().max(500), projectId: optionalId }),
  imports: z.looseObject({ projectId: id, userId: id, rows: z.array(z.looseObject({})) }),
  importMappings: z.looseObject({ name: line }),
  sharedSteps: z.looseObject({ name: line, steps: z.array(z.looseObject({})) }),
  templates: z.looseObject({ name: line }),
};

export function checkRecord(collection: string, record: Row) {
  const result = RECORDS[collection]?.safeParse(record);
  if (!result || result.success) return;
  const [issue] = result.error.issues;
  throw new HttpError(400, `${record.id} was not saved: ${issue?.path.join('.') || 'the record'} is not valid (${issue?.message}).`);
}

const op = z.object({
  type: z.enum(['create', 'update', 'remove']), collection: z.string(), id: z.string().min(1).max(100),
  record: z.looseObject({ id: z.string() }).optional(), rev: z.number().int().optional(),
});

export function readOps(body: unknown): Op[] {
  const parsed = z.object({ ops: z.array(op) }).safeParse(body);
  const ops = parsed.success ? parsed.data.ops : [];
  const keys = new Set(ops.map((o) => `${o.collection}/${o.id}`));
  if (!parsed.success || keys.size !== ops.length || !ops.every((o) => isCollection(o.collection) && (o.type === 'remove' || o.record?.id === o.id))) {
    throw new HttpError(400, 'The request has an invalid list of changes.');
  }
  ops.forEach((o) => {
    if (!o.record) return;
    // Role IDs are names, with spaces. All others are generated.
    if (o.type === 'create' && !(o.collection === 'roles' ? line.max(60) : id).safeParse(o.id).success) throw new HttpError(400, 'A record has an invalid ID.');
    checkRecord(o.collection, o.record);
  });
  return ops;
}

export function readBody<T>(schema: z.ZodType<T>, body: unknown): T {
  const parsed = schema.safeParse(body);
  if (parsed.success) return parsed.data;
  throw new HttpError(400, parsed.error.issues[0]?.message || 'The request is not valid.');
}
