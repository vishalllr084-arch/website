import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useData } from '../../context/dataStore';
import { useAction, useForm, useScope } from '../../hooks/useApp';
import { deleteProject, saveProject } from '../../services/projects';
import { PROJECT_STATUSES } from '../../utils/constants';
import { dayKey, plural, uid } from '../../utils/format';
import { choose, optionalUrl, required } from '../../utils/validate';
import { Button, IconButton } from '../common/Button';
import { CheckList, SelectField, TextArea, TextField } from '../common/Fields';
import { FormModal } from '../common/Overlay';

const SCHEMA = {
  name: required('a project name'),
  key: [required('a short key'), (v) => (/^[A-Z][A-Z0-9]{1,5}$/.test(v) ? undefined : 'Use 2 to 6 letters or digits, starting with a letter')],
  leadId: choose('a project lead'),
  targetDate: (v, all) => (v && all.startDate && v < all.startDate ? 'The target date is before the start date' : undefined),
  environments: (list) => {
    const names = list.map((e) => e.name.trim().toLowerCase());
    if (!list.length) return 'Add at least one environment';
    if (names.some((n) => !n)) return 'Every environment needs a name';
    if (new Set(names).size !== names.length) return 'Environment names must be different';
    return list.map((e) => optionalUrl(e.url)).find(Boolean);
  },
};

export function ProjectForm({ project, onClose }) {
  const users = useData((s) => s.users).filter((u) => u.status === 'Active' || project?.memberIds.includes(u.id));
  const { values, set, bind, errors, check } = useForm(() => ({
    name: '', key: '', description: '', status: 'Active', leadId: '', memberIds: [], startDate: dayKey(), targetDate: '',
    environments: [{ id: uid(), name: 'QA', url: '' }], ...project,
  }), SCHEMA);
  const [run, busy] = useAction();
  const patchEnv = (id, field, v) => set('environments', values.environments.map((e) => (e.id === id ? { ...e, [field]: v } : e)));
  const submit = async () => {
    if (!check()) return;
    const data = { ...values, name: values.name.trim(), environments: values.environments.map((e) => ({ ...e, name: e.name.trim() })) };
    delete data.stats; // display-only value added by the projects table
    if (await run(() => saveProject(project?.id, data), (p) => (project ? `${p.name} saved` : `${p.name} created`))) onClose();
  };
  return (
    <FormModal title={project ? `Edit ${project.name}` : 'Create project'} submitLabel={project ? 'Save changes' : 'Create project'} busy={busy} onClose={onClose} onSubmit={submit}>
      <div className="grid gap-4">
        <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
          <TextField label="Project name" required {...bind('name')} />
          <TextField label="Key" required maxLength={6} {...bind('key')} onChange={(v) => set('key', v.toUpperCase())} />
        </div>
        <TextArea label="Description" {...bind('description')} />
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField label="Project lead" required options={users.filter((u) => u.role !== 'Viewer').map((u) => ({ value: u.id, label: u.name }))} placeholder="Choose a lead" {...bind('leadId')} />
          <SelectField label="Status" options={PROJECT_STATUSES} {...bind('status')} />
          <TextField type="date" label="Start date" {...bind('startDate')} />
          <TextField type="date" label="Target date" {...bind('targetDate')} />
        </div>
        <CheckList
          label="Members" value={values.memberIds} onChange={(v) => set('memberIds', v)} options={users.map((u) => ({ value: u.id, label: u.name, note: u.role }))}
          hint="Members can open the project and be given work. The lead is always a member."
        />
        <fieldset>
          <legend className="mb-1 font-semibold">Environments</legend>
          <div className="space-y-2">
            {values.environments.map((e, i) => (
              <div key={e.id} className="flex gap-2">
                <input className="input !w-36" aria-label={`Environment ${i + 1} name`} placeholder="Name" value={e.name} onChange={(x) => patchEnv(e.id, 'name', x.target.value)} />
                <input className="input" type="url" aria-label={`Environment ${i + 1} URL`} placeholder="https://" value={e.url} onChange={(x) => patchEnv(e.id, 'url', x.target.value)} />
                <IconButton icon={Trash2} label={`Remove environment ${i + 1}`} onClick={() => set('environments', values.environments.filter((x) => x.id !== e.id))} />
              </div>
            ))}
          </div>
          {errors.environments && <p className="mt-1 text-fail" role="alert">{errors.environments}</p>}
          <Button size="sm" className="mt-2" icon={Plus} onClick={() => set('environments', [...values.environments, { id: uid(), name: '', url: '' }])}>Add environment</Button>
        </fieldset>
      </div>
    </FormModal>
  );
}

/** Deleting a project removes a lot, so the person types its key to confirm. */
export function DeleteProject({ project, onClose, onDeleted = onClose }) {
  const [typed, setTyped] = useState('');
  const [tried, setTried] = useState(false);
  const [run, busy] = useAction();
  const { cases, defects, cycles } = useScope({ allProjects: true });
  const count = (list) => list.filter((r) => r.projectId === project.id).length;
  const matches = typed.trim().toUpperCase() === project.key;
  const submit = async () => {
    setTried(true);
    if (matches && await run(() => deleteProject(project.id), `${project.name} deleted`)) onDeleted();
  };
  return (
    <FormModal size="sm" title={`Delete ${project.name}?`} submitLabel="Delete project" busy={busy} onClose={onClose} onSubmit={submit}>
      <p className="mb-4">This permanently deletes {plural(count(cases), 'test case')}, {plural(count(cycles), 'test cycle')}, {plural(count(defects), 'defect')} and all results. It cannot be undone.</p>
      <TextField label={`Type ${project.key} to confirm`} value={typed} onChange={setTyped} error={tried && !matches ? `Type ${project.key} exactly` : undefined} />
    </FormModal>
  );
}
