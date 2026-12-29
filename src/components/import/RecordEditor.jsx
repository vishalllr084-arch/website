import { useState } from 'react';
import { FIELD, knownValue, plain } from '../../services/import/fields';
import { CASE_STATUSES, IMPORTANCE, PRIORITIES, TEST_TYPES } from '../../utils/constants';
import { SelectField, TextArea, TextField } from '../common/Fields';
import { FormModal } from '../common/Overlay';
import { StepsEditor } from '../testcases/StepsEditor';
import { Block, Message } from './parts';

const CHOICES = { importance: IMPORTANCE, priority: PRIORITIES, type: TEST_TYPES, status: CASE_STATUSES };

/** Corrects one record before it is imported. Saving it also confirms the uncertain matches. */
export function RecordEditor({ record, context, onSave, onClose }) {
  const [values, setValues] = useState(() => {
    const user = record.data.assignedTo && context.users.find((u) => u.id === record.data.assignedTo);
    const suite = record.values.suite && context.suites.find((s) => plain(s.name) === plain(record.values.suite));
    const module = context.modules.find((m) => plain(m) === plain(record.values.module)) || record.values.module;
    return { ...record.values, module, ...(user ? { assignedTo: user.email } : {}), ...(suite ? { suite: suite.name } : {}) };
  });
  const [steps, setSteps] = useState(record.steps);
  const [custom, setCustom] = useState(record.custom);
  const bind = (f) => ({ label: FIELD[f].label, value: values[f] || '', onChange: (v) => setValues((old) => ({ ...old, [f]: v })) });
  // A value the app does not know stays selectable, so nothing changes unless the person changes it.
  const withCurrent = (options, value) => (value && !options.some((o) => (o.value ?? o) === value) ? [...options, { value, label: `${value} (not in the app)` }] : options);
  const choice = (f) => { const value = knownValue(f, values[f]) || values[f] || ''; return { ...bind(f), value, placeholder: 'Not set', options: withCurrent(CHOICES[f], value) }; };

  const submit = () => onSave({
    values: Object.fromEntries(Object.entries(values).map(([k, v]) => [k, v?.trim()]).filter(([, v]) => v)), custom,
    steps: steps.map((s) => ({ ...s, action: s.action.trim(), expected: s.expected.trim(), actual: s.actual.trim() })).filter((s) => s.action || s.expected || s.actual),
  });
  return (
    <FormModal size="xl" title={`Edit row ${record.row}`} submitLabel="Save record" onClose={onClose} onSubmit={submit}>
      <div className="space-y-6">
        {(record.errors.length > 0 || record.review.length > 0) && (
          <div className="space-y-1.5 rounded-lg border bg-sunken px-4 py-3">
            {record.errors.map((t) => <Message key={t} level="error">{t}</Message>)}{record.review.map((t) => <Message key={t} level="review">{t}</Message>)}
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <TextField className="sm:col-span-2 lg:col-span-3" required {...bind('name')} />
          <SelectField required {...bind('module')} placeholder="Not set" options={withCurrent(context.modules, values.module)} />
          <TextField {...bind('subModule')} />
          <TextField {...bind('enhancement')} />
          <SelectField {...bind('suite')} placeholder="No suite" options={withCurrent(context.suites.map((s) => s.name), values.suite)} />
          <SelectField {...choice('importance')} /><SelectField {...choice('priority')} /><SelectField {...choice('type')} />
          <SelectField {...choice('status')} /><TextField {...bind('environment')} />
          <SelectField {...bind('assignedTo')} placeholder="Unassigned" options={withCurrent(context.users.map((u) => ({ value: u.email, label: u.name })), values.assignedTo)} />
          <TextField label="ID in the file" value={values.id || ''} onChange={(v) => setValues((old) => ({ ...old, id: v }))} />
          <TextField className="sm:col-span-2" {...bind('scenario')} />
        </div>
        <div className="grid gap-4 md:grid-cols-2"><TextArea {...bind('description')} /><TextArea {...bind('preconditions')} /><TextArea {...bind('testData')} /><TextArea {...bind('comments')} /></div>
        {Object.keys(custom).length > 0 && (
          <Block title="Additional fields"><div className="grid gap-4 md:grid-cols-2">{Object.entries(custom).map(([name, text]) => <TextArea key={name} label={name} rows={2} value={text} onChange={(v) => setCustom((old) => ({ ...old, [name]: v }))} />)}</div></Block>
        )}
        <Block title="Steps and results"><StepsEditor value={steps} onChange={setSteps} allowShared={false} /></Block>
      </div>
    </FormModal>
  );
}
