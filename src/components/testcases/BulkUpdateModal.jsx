import { useState } from 'react';
import { useAction, useMembers, useModules, useScope } from '../../hooks/useApp';
import { useData } from '../../context/dataStore';
import { bulkUpdateCases } from '../../services/testCases';
import { AUTOMATION_STATES, IMPORTANCE, PRIORITIES, TEST_TYPES } from '../../utils/constants';
import { SelectField, TextField } from '../common/Fields';
import { FormModal } from '../common/Overlay';
import { enhancementNames } from '../../utils/enhancements';
import { plural } from '../../utils/format';

export function BulkUpdateModal({ cases, onClose, onDone }) {
  const [patch, setPatch] = useState({});
  const [run, busy] = useAction();
  const modules = Object.keys(useModules());
  const enhancements = enhancementNames(useScope().cases);
  const projectIds = [...new Set(cases.map((c) => c.projectId))];
  const oneProject = projectIds.length === 1 ? projectIds[0] : null;
  const members = useMembers(oneProject);
  const suites = useData((s) => s.suites).filter((s) => s.projectId === oneProject);
  const environments = useData((s) => s.projects).find((p) => p.id === oneProject)?.environments || [];
  const change = (key) => (v) => setPatch((p) => { const next = { ...p }; if (v.trim()) next[key] = v; else delete next[key]; return next; });
  const field = (key, label, options) => <SelectField label={label} value={patch[key] ?? ''} placeholder="Keep current value" options={options} onChange={change(key)} />;
  const submit = async () => {
    if (!Object.keys(patch).length) return;
    // Sub modules belong to a module, so changing the module clears them.
    const values = { ...patch, ...(patch.module ? { subModule: '' } : {}), ...(patch.suiteId === 'none' ? { suiteId: null } : {}), ...(patch.enhancement ? { enhancement: patch.enhancement.trim() } : {}) };
    if (await run(() => bulkUpdateCases(cases.map((c) => c.id), values), `${plural(cases.length, 'test case')} updated`)) onDone();
  };
  return (
    <FormModal title={`Update ${plural(cases.length, 'test case')}`} submitLabel="Update test cases" busy={busy} onClose={onClose} onSubmit={submit}>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField className="sm:col-span-2" label="Enhancement" value={patch.enhancement ?? ''} placeholder="Keep current value" options={enhancements} onChange={change('enhancement')} />
        {field('type', 'Test type', TEST_TYPES)}
        {field('priority', 'Priority', PRIORITIES)}
        {field('importance', 'Importance', IMPORTANCE)}
        {field('module', 'Module', modules)}
        {field('automation', 'Automation', AUTOMATION_STATES)}
        {oneProject && field('assignedTo', 'Assigned to', members)}
        {oneProject && field('suiteId', 'Test suite', [{ value: 'none', label: 'No suite' }, ...suites.map((s) => ({ value: s.id, label: s.name }))])}
        {oneProject && field('environment', 'Environment', environments.map((e) => e.name))}
      </div>
      {!oneProject && <p className="mt-4 text-muted">Select cases from a single project to also change the assignee, suite or environment.</p>}
    </FormModal>
  );
}
