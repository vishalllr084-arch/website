import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useAction, useCurrentUser, useForm, useMembers, useModules, useScope } from '../../hooks/useApp';
import { saveDefect } from '../../services/defects';
import { DEFECT_TYPES, IMPORTANCE, PRIORITIES } from '../../utils/constants';
import { similarDefects } from '../../utils/defects';
import { choose, required } from '../../utils/validate';
import { Attachments } from '../common/Attachments';
import { SelectField, TextArea, TextField } from '../common/Fields';
import { FormModal } from '../common/Overlay';
import { Tag } from '../common/Status';

const SCHEMA = {
  title: required('a title'), projectId: choose('a project'), module: choose('a module'),
  stepsToReproduce: required('the steps to reproduce'), expected: required('the expected result'), actual: required('the actual result'),
};
const FIELDS = ['title', 'description', 'projectId', 'module', 'caseId', 'runId', 'stepsToReproduce', 'expected', 'actual', 'severity', 'priority', 'environment', 'assignedTo', 'attachments', 'type', 'dueDate', 'foundIn'];

/**
 * defect: edit an existing one. draft: starting values for a new one.
 * fromTest: { note, save(values), message(defect) } reports it from a test, which stays the related test case.
 */
export function DefectForm({ defect, draft, fromTest, onClose, onSaved }) {
  const { accessible, projectId } = useScope();
  const { cases, defects } = useScope({ allProjects: true });
  const me = useCurrentUser();
  const modules = Object.keys(useModules());
  const source = defect || draft || {};
  const { values, set, setValues, bind, check } = useForm(() => ({
    title: '', description: '', projectId, module: '', caseId: '', runId: null, stepsToReproduce: '', expected: '', actual: '', severity: 'Medium', priority: 'P2', environment: '', assignedTo: '', attachments: [], type: '', dueDate: '', foundIn: '',
    ...Object.fromEntries(FIELDS.filter((f) => source[f] != null).map((f) => [f, source[f]])),
  }), SCHEMA);
  const members = useMembers(values.projectId, defect?.assignedTo);
  const [run, busy] = useAction();
  // Only for a new defect: it may have been reported already.
  const similar = useMemo(() => (defect ? [] : similarDefects(values.title, defects.filter((d) => d.projectId === values.projectId))), [defect, values.title, values.projectId, defects]);
  const environments = accessible.find((p) => p.id === values.projectId)?.environments.map((e) => e.name) || [];
  if (values.module && !modules.includes(values.module)) modules.push(values.module);
  if (values.environment && !environments.includes(values.environment)) environments.push(values.environment);

  const pickCase = (caseId) => {
    const c = cases.find((x) => x.id === caseId);
    setValues((v) => ({ ...v, caseId, runId: caseId === v.caseId ? v.runId : null, module: v.module || c?.module || '', stepsToReproduce: v.stepsToReproduce || c?.steps.map((s, i) => `${i + 1}. ${s.action}`).join('\n') || '' }));
  };
  const submit = async () => {
    if (!check()) return;
    const data = { ...values, title: values.title.trim(), foundIn: values.foundIn.trim(), caseId: values.caseId || null, assignedTo: values.assignedTo || null };
    const saved = await run(() => (fromTest ? fromTest.save(data) : saveDefect(defect?.id, data)), (d) => (fromTest ? fromTest.message(d) : defect ? `${d.id} saved` : `${d.id} reported`));
    if (saved) { onClose(); onSaved?.(saved); }
  };
  return (
    <FormModal size="lg" title={defect ? `Edit ${defect.id}` : 'Report defect'} submitLabel={defect ? 'Save changes' : 'Report defect'} busy={busy} onClose={onClose} onSubmit={submit}>
      {fromTest?.note && <p className="mb-4 rounded-lg bg-sunken px-3 py-2">{fromTest.note}</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField className="sm:col-span-2" label="Title" required autoFocus placeholder="What goes wrong, and where" {...bind('title')} />
        {similar.length > 0 && (
          <div role="status" className="rounded-lg border !border-blocked/50 bg-blocked/8 px-3 py-2 sm:col-span-2">
            <p className="font-semibold">Already reported?</p>
            <ul>{similar.map((d) => <li key={d.id} className="flex flex-wrap items-center gap-x-2"><Link className="link" to={`/defects/${d.id}`} target="_blank">{d.id}</Link><span className="min-w-0">{d.title}</span><span className="text-muted"><Tag>{d.status}</Tag></span></li>)}</ul>
          </div>
        )}
        <SelectField label="Project" required disabled={!!defect || !!draft} placeholder="Choose a project" options={accessible.map((p) => ({ value: p.id, label: p.name }))} {...bind('projectId')} onChange={(v) => setValues((old) => ({ ...old, projectId: v, caseId: '', assignedTo: '', environment: '' }))} />
        <SelectField label="Related test case" placeholder="None" disabled={!!fromTest} options={cases.filter((c) => c.projectId === values.projectId).map((c) => ({ value: c.id, label: `${c.id} ${c.name}` }))} {...bind('caseId')} onChange={pickCase} />
        <SelectField label="Module" required placeholder="Choose a module" options={modules} {...bind('module')} />
        <SelectField label="Environment" placeholder="Not set" options={environments} {...bind('environment')} />
        <SelectField label="Severity" options={IMPORTANCE} {...bind('severity')} />
        <SelectField label="Priority" options={PRIORITIES} {...bind('priority')} />
        <SelectField label="Type" placeholder="Not set" options={DEFECT_TYPES} {...bind('type')} />
        <TextField label="Found in build" {...bind('foundIn')} />
        <div>
          <SelectField label="Assigned to" placeholder="Unassigned" options={members} {...bind('assignedTo')} />
          {values.assignedTo !== me.id && members.some((m) => m.value === me.id) && <button type="button" className="link mt-1" onClick={() => set('assignedTo', me.id)}>Assign to me</button>}
        </div>
        <TextField type="date" label="Due date" {...bind('dueDate')} />
        <TextArea className="sm:col-span-2" label="Description" {...bind('description')} />
        <TextArea className="sm:col-span-2" label="Steps to reproduce" required rows={4} {...bind('stepsToReproduce')} />
        <TextArea label="Expected result" required {...bind('expected')} />
        <TextArea label="Actual result" required {...bind('actual')} />
        <div className="sm:col-span-2"><h3 className="mb-1 font-semibold">Attachments</h3><Attachments value={values.attachments} onChange={(v) => set('attachments', v)} /></div>
      </div>
    </FormModal>
  );
}
