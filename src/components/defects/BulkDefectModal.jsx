import { useState } from 'react';
import { useAction, useMembers, useModules } from '../../hooks/useApp';
import { updateDefects } from '../../services/defects';
import { DEFECT_TYPES, IMPORTANCE, PRIORITIES } from '../../utils/constants';
import { plural } from '../../utils/format';
import { SelectField, TextField } from '../common/Fields';
import { FormModal } from '../common/Overlay';

export function BulkDefectModal({ defects, onClose, onDone }) {
  const [patch, setPatch] = useState({});
  const [error, setError] = useState('');
  const [run, busy] = useAction();
  const modules = Object.keys(useModules());
  const projects = [...new Set(defects.map((d) => d.projectId))];
  const members = useMembers(projects.length === 1 ? projects[0] : null);
  const change = (key) => (v) => { setError(''); setPatch(({ [key]: _old, ...rest }) => (v ? { ...rest, [key]: v } : rest)); };
  const field = (key, label, options) => <SelectField label={label} value={patch[key] ?? ''} placeholder="Keep current value" options={options} onChange={change(key)} />;
  const submit = async () => {
    if (!Object.keys(patch).length) { setError('Choose at least one value to change.'); return; }
    const values = { ...patch, ...(patch.assignedTo === 'none' && { assignedTo: null }) };
    if (await run(() => updateDefects(defects.map((d) => d.id), values), `${plural(defects.length, 'defect')} updated`)) onDone();
  };
  return (
    <FormModal title={`Assign or update ${plural(defects.length, 'defect')}`} submitLabel="Update defects" busy={busy} onClose={onClose} onSubmit={submit}>
      <div className="grid gap-4 sm:grid-cols-2">
        {projects.length === 1 && <div className="sm:col-span-2">{field('assignedTo', 'Assigned to', [{ value: 'none', label: 'Unassigned' }, ...members])}</div>}
        {field('severity', 'Severity', IMPORTANCE)}
        {field('priority', 'Priority', PRIORITIES)}
        {field('type', 'Type', DEFECT_TYPES)}
        {field('module', 'Module', modules)}
        <TextField type="date" label="Due date" value={patch.dueDate ?? ''} onChange={change('dueDate')} />
      </div>
      {projects.length > 1 && <p className="mt-4 text-muted">Select defects from a single project to also assign them.</p>}
      {error && <p role="alert" className="mt-4 text-fail">{error}</p>}
    </FormModal>
  );
}
