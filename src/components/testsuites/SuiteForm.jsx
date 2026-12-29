import { useAction, useForm, useLookup, useMembers, useModules, useScope } from '../../hooks/useApp';
import { assignCasesToSuite, deleteSuite, saveSuite } from '../../services/suites';
import { plural } from '../../utils/format';
import { choose, required } from '../../utils/validate';
import { SelectField, TextArea, TextField } from '../common/Fields';
import { ConfirmDialog, FormModal } from '../common/Overlay';
import { CasePicker } from '../testcases/CasePicker';

const SCHEMA = { name: required('a suite name'), projectId: choose('a project'), module: choose('a module') };

export function SuiteForm({ suite, onClose, onSaved }) {
  const { accessible, projectId } = useScope();
  const modules = Object.keys(useModules());
  const { values, setValues, bind, check } = useForm(() => ({
    name: suite?.name || '', projectId: suite?.projectId || projectId || (accessible.length === 1 ? accessible[0].id : ''),
    module: suite?.module || '', description: suite?.description || '', ownerId: suite?.ownerId || '',
  }), SCHEMA);
  const members = useMembers(values.projectId, suite?.ownerId);
  const [run, busy] = useAction();
  if (suite && !modules.includes(suite.module)) modules.push(suite.module);
  const submit = async () => {
    if (!check()) return;
    const saved = await run(() => saveSuite(suite?.id, { ...values, name: values.name.trim(), ownerId: values.ownerId || null }), (s) => (suite ? `${s.name} saved` : `${s.name} created`));
    if (saved) { onClose(); onSaved?.(saved); }
  };
  return (
    <FormModal title={suite ? `Edit ${suite.name}` : 'Create test suite'} submitLabel={suite ? 'Save changes' : 'Create test suite'} busy={busy} onClose={onClose} onSubmit={submit}>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField className="sm:col-span-2" label="Suite name" required {...bind('name')} />
        <SelectField
          label="Project" required disabled={!!suite} placeholder="Choose a project" options={accessible.map((p) => ({ value: p.id, label: p.name }))}
          {...bind('projectId')} onChange={(v) => setValues((old) => ({ ...old, projectId: v, ownerId: '' }))}
        />
        <SelectField label="Module" required placeholder="Choose a module" options={modules} {...bind('module')} />
        <SelectField className="sm:col-span-2" label="Owner" placeholder="No owner" options={members} {...bind('ownerId')} />
        <TextArea className="sm:col-span-2" label="Description" {...bind('description')} />
      </div>
    </FormModal>
  );
}

/** Puts test cases of the suite's project in the suite. */
export function AssignToSuite({ suite, onClose }) {
  const { cases } = useScope({ allProjects: true });
  const { suiteName } = useLookup();
  return (
    <CasePicker
      title={`Assign test cases to ${suite.name}`} cases={cases.filter((c) => c.projectId === suite.projectId && c.suiteId !== suite.id)} submitLabel="Assign test cases"
      note={(c) => (c.suiteId ? `In ${suiteName(c.suiteId)}` : 'No suite')} onSubmit={(ids) => assignCasesToSuite(suite.id, ids)} message={(n) => `${plural(n, 'test case')} assigned`} onClose={onClose}
    />
  );
}

export function DeleteSuite({ suite, caseCount, onClose, onDeleted = onClose }) {
  const [run, busy] = useAction();
  return (
    <ConfirmDialog
      title={`Delete ${suite.name}?`} confirmLabel="Delete suite" busy={busy} onClose={onClose}
      onConfirm={async () => { if (await run(() => deleteSuite(suite.id), `${suite.name} deleted`)) onDeleted(); }}
    >
      {caseCount ? `Its ${plural(caseCount, 'test case')} will stay in the project without a suite.` : 'The suite is empty, so no test cases are affected.'}
    </ConfirmDialog>
  );
}
