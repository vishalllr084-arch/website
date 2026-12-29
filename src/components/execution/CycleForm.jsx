import { useAction, useForm, useMembers, useScope } from '../../hooks/useApp';
import { createCycle, updateCycle } from '../../services/executions';
import { dayKey, plural } from '../../utils/format';
import { choose, required } from '../../utils/validate';
import { CheckList, SelectField, TextArea, TextField } from '../common/Fields';
import { FormModal } from '../common/Overlay';

const BASE = {
  name: required('a cycle name'), projectId: choose('a project'), environment: choose('an environment'),
  endDate: (v, all) => (v && all.startDate && v < all.startDate ? 'The end date is before the start date' : undefined),
};
const NEW = {
  ...BASE,
  suiteIds: (v) => (v.length ? undefined : 'Choose at least one suite'),
  testers: (v, all) => (all.assign === 'people' && !v.length ? 'Choose at least one tester' : undefined),
};

const { suiteIds: _suiteIds, ...NEW_FROM_CASES } = NEW;

/** from: { name, cases } starts a new cycle with these test cases, instead of asking for suites. */
export function CycleForm({ cycle, from, onClose, onSaved }) {
  const { accessible: all, projectId: current } = useScope();
  const accessible = from ? all.filter((p) => from.cases.some((c) => c.projectId === p.id)) : all; // a cycle belongs to one project
  const projectId = from ? accessible[0]?.id || '' : current;
  const { suites, cases } = useScope({ allProjects: true });
  const { values, set, setValues, bind, errors, check } = useForm(() => (cycle
    ? { name: cycle.name, projectId: cycle.projectId, environment: cycle.environment, build: cycle.build, description: cycle.description, startDate: cycle.startDate, endDate: cycle.endDate }
    : { name: from?.name || '', projectId, environment: accessible.find((p) => p.id === projectId)?.environments[0]?.name || '', build: '', description: '', startDate: dayKey(), endDate: '', suiteIds: [], assign: 'case', testers: [] }), cycle ? BASE : from ? NEW_FROM_CASES : NEW);
  const members = useMembers(values.projectId);
  const [run, busy] = useAction();
  const project = accessible.find((p) => p.id === values.projectId);
  const environments = project?.environments.map((e) => e.name) || [];
  if (cycle && !environments.includes(cycle.environment)) environments.push(cycle.environment);
  const count = (suiteId) => cases.filter((c) => c.suiteId === suiteId).length;
  const caseIds = cycle ? [] : (from ? from.cases.filter((c) => c.projectId === values.projectId) : cases.filter((c) => values.suiteIds.includes(c.suiteId))).map((c) => c.id);

  const changeProject = (id) => setValues((v) => ({ ...v, projectId: id, suiteIds: [], testers: [], environment: accessible.find((p) => p.id === id)?.environments[0]?.name || '' }));
  const submit = async () => {
    if (!check()) return;
    const { assign, testers, ...data } = values;
    const saved = await run(
      () => (cycle ? updateCycle(cycle.id, data) : createCycle({ ...data, caseIds, testers: assign === 'people' ? testers : [] })),
      (c) => (cycle ? `${c.name} saved` : `${c.name} created with ${plural(caseIds.length, 'test')}`),
    );
    if (saved) { onClose(); onSaved?.(saved); }
  };
  return (
    <FormModal title={cycle ? `Edit ${cycle.name}` : from ? `Run ${plural(caseIds.length, 'test case')}` : 'Create test cycle'} submitLabel={cycle ? 'Save changes' : from ? 'Start testing' : 'Create test cycle'} busy={busy} onClose={onClose} onSubmit={submit}>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField className="sm:col-span-2" label="Cycle name" required placeholder="Release 4.3 regression" {...bind('name')} />
        <SelectField label="Project" required disabled={!!cycle} placeholder="Choose a project" options={accessible.map((p) => ({ value: p.id, label: p.name }))} {...bind('projectId')} onChange={changeProject} />
        <SelectField label="Environment" required placeholder="Choose an environment" options={environments} {...bind('environment')} />
        <TextField label="Build or version" {...bind('build')} />
        <span className="max-sm:hidden" />
        <TextField type="date" label="Start date" {...bind('startDate')} />
        <TextField type="date" label="End date" {...bind('endDate')} />
        <TextArea className="sm:col-span-2" label="Description" rows={2} {...bind('description')} />
        {!cycle && (
          <div className="grid gap-4 sm:col-span-2">
            {!from && <CheckList
              label="Test suites" required value={values.suiteIds} onChange={(v) => set('suiteIds', v)} error={errors.suiteIds}
              hint={`${plural(caseIds.length, 'test case')} will be added.`} empty={values.projectId ? 'This project has no suites yet.' : 'Choose a project first.'}
              options={suites.filter((s) => s.projectId === values.projectId).map((s) => ({ value: s.id, label: s.name, note: plural(count(s.id), 'case'), disabled: !count(s.id) }))}
            />}
            <SelectField label="Assign tests to" options={[{ value: 'case', label: 'The person already assigned to each test case' }, { value: 'people', label: 'Testers I choose, shared evenly' }]} {...bind('assign')} />
            {values.assign === 'people' && <CheckList label="Testers" value={values.testers} onChange={(v) => set('testers', v)} options={members} error={errors.testers} />}
          </div>
        )}
      </div>
    </FormModal>
  );
}
