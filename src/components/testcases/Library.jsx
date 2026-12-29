import { useState } from 'react';
import { FileStack, Library as LibraryIcon, Pencil, Plus, Trash2 } from 'lucide-react';
import { useData } from '../../context/dataStore';
import { useAction, useCan, useForm, useLookup } from '../../hooks/useApp';
import { deleteSharedSteps, deleteTemplate, saveSharedSteps, saveTemplate } from '../../services/library';
import { IMPORTANCE, PRIORITIES, TEST_TYPES } from '../../utils/constants';
import { formatDate, plural } from '../../utils/format';
import { required } from '../../utils/validate';
import { Button } from '../common/Button';
import { EmptyState } from '../common/Feedback';
import { SelectField, TextArea, TextField } from '../common/Fields';
import { ConfirmDialog, FormModal } from '../common/Overlay';
import { Menu } from '../common/Page';
import { newStep, StepsEditor, validSteps } from './StepsEditor';

const SCHEMA = { name: required('a name'), steps: validSteps };
const BLANK = { name: '', description: '', type: 'Functional', importance: 'Medium', priority: 'P2', scenario: '', preconditions: '', testData: '' };

function LibraryForm({ kind, record, onClose }) {
  const isTemplate = kind === 'template';
  const noun = isTemplate ? 'template' : 'shared steps';
  const source = record ? { ...record, ...record.data } : {};
  const { values, set, bind, errors, check } = useForm(() => ({ ...BLANK, ...source, steps: source.steps || [newStep()] }), SCHEMA);
  const [run, busy] = useAction();
  const submit = async () => {
    if (!check()) return;
    const { name, description, type, importance, priority, scenario, preconditions, testData, steps } = values;
    const work = isTemplate
      ? () => saveTemplate(record?.id, { name, description, data: { type, importance, priority, scenario, preconditions, testData, steps } })
      : () => saveSharedSteps(record?.id, { name, steps });
    if (await run(work, isTemplate ? 'Template saved' : 'Shared steps saved')) onClose();
  };
  return (
    <FormModal size="lg" title={`${record ? 'Edit' : 'New'} ${noun}`} submitLabel={`Save ${noun}`} busy={busy} onClose={onClose} onSubmit={submit}>
      <div className="grid gap-4">
        <TextField label="Name" required {...bind('name')} />
        {isTemplate && (
          <>
            <TextArea label="When to use it" rows={2} {...bind('description')} />
            <div className="grid gap-4 sm:grid-cols-3">
              <SelectField label="Test type" options={TEST_TYPES} {...bind('type')} />
              <SelectField label="Importance" options={IMPORTANCE} {...bind('importance')} />
              <SelectField label="Priority" options={PRIORITIES} {...bind('priority')} />
            </div>
            <TextField label="Test scenario" {...bind('scenario')} />
            <TextArea label="Preconditions" rows={2} {...bind('preconditions')} />
            <TextArea label="Test data" rows={2} {...bind('testData')} />
          </>
        )}
        <StepsEditor value={values.steps} onChange={(v) => set('steps', v)} error={errors.steps} showActual={false} allowShared={false} />
      </div>
    </FormModal>
  );
}

/** Lists either templates or shared steps. kind: 'template' | 'sharedSteps' */
export function LibraryList({ kind }) {
  const isTemplate = kind === 'template';
  const records = useData((s) => (isTemplate ? s.templates : s.sharedSteps));
  const { userName } = useLookup();
  const manage = useCan()('library.manage');
  const canCreate = useCan()('cases.edit');
  const [editing, setEditing] = useState(null); // record, 'new' or null
  const [deleting, setDeleting] = useState(null);
  const [run, busy] = useAction();
  const add = manage && <Button icon={Plus} onClick={() => setEditing('new')}>{isTemplate ? 'New template' : 'New shared steps'}</Button>;
  return (
    <div className="p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-xl text-muted">{isTemplate ? 'Templates fill in a new test case with common details and steps.' : 'Shared steps are sequences you can insert into any test case. Later edits do not change cases that already use them.'}</p>
        {records.length > 0 && add}
      </div>
      {!records.length && <EmptyState icon={isTemplate ? FileStack : LibraryIcon} title={isTemplate ? 'No templates yet' : 'No shared steps yet'} action={add}>Save the first one to reuse it across test cases.</EmptyState>}
      <ul className="divide-y divide-line rounded-xl border empty:hidden">
        {records.map((r) => {
          const steps = isTemplate ? r.data.steps : r.steps;
          return (
            <li key={r.id} className="p-4">
              <div className="flex items-start justify-between gap-3">
                <div><h3 className="font-bold">{r.name}</h3>{r.description && <p>{r.description}</p>}<p className="text-muted">{plural(steps.length, 'step')}, added by {userName(r.createdBy)} on {formatDate(r.createdAt)}</p></div>
                <div className="flex gap-1">
                  {isTemplate && canCreate && <Button size="sm" to={`/cases/new?template=${r.id}`}>Use template</Button>}
                  <Menu label={`Actions for ${r.name}`} items={[{ label: 'Edit', icon: Pencil, hidden: !manage, onClick: () => setEditing(r) }, { label: 'Delete', icon: Trash2, danger: true, hidden: !manage, onClick: () => setDeleting(r) }]} />
                </div>
              </div>
              <details className="mt-2"><summary className="link w-fit">Show steps</summary>
                <ol className="mt-2 list-decimal space-y-1 pl-5">{steps.map((s) => <li key={s.id}>{s.action} <span className="text-muted">Expected: {s.expected}</span></li>)}</ol>
              </details>
            </li>
          );
        })}
      </ul>
      {editing && <LibraryForm kind={kind} record={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      {deleting && <ConfirmDialog title={`Delete ${deleting.name}?`} confirmLabel="Delete" busy={busy} onClose={() => setDeleting(null)} onConfirm={async () => { if (await run(() => (isTemplate ? deleteTemplate : deleteSharedSteps)(deleting.id), `${deleting.name} deleted`)) setDeleting(null); }}>Test cases that already use it are not affected.</ConfirmDialog>}
    </div>
  );
}
