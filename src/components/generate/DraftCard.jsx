import { AlertTriangle, Pencil, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { IMPORTANCE, PRIORITIES } from '../../utils/constants';
import { Button, IconButton } from '../common/Button';
import { SelectField, TextArea, TextField } from '../common/Fields';
import { Details } from '../common/Page';
import { Tag } from '../common/Status';
import { StepNumber } from '../common/StepNumber';
import { StepsEditor } from '../testcases/StepsEditor';
import { KINDS } from './kinds';

/** One test case that AI wrote, before it is saved. similar: test cases of the project with nearly the same name. */
export function DraftCard({ draft, number, similar, editing, onEdit, onChange, onRemove }) {
  const { values: v, selected } = draft;
  const set = (field) => (value) => onChange({ values: { ...v, [field]: value } });
  return (
    <article className={`panel p-5 ${selected ? '' : 'opacity-65'}`} aria-label={`Test case ${number}`}>
      <div className="flex items-start gap-3">
        <input type="checkbox" className="mt-1" aria-label={`Select ${v.name}`} checked={selected} onChange={(e) => onChange({ selected: e.target.checked })} />
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-bold break-words">{v.name || 'No name'}</h2>
          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-muted"><span>{KINDS[v.kind]?.label}</span><Tag>{v.importance}</Tag><Tag>{v.priority}</Tag></p>
        </div>
        <Button size="sm" icon={editing ? undefined : Pencil} onClick={() => onEdit(!editing)}>{editing ? 'Done' : 'Edit'}</Button>
        <IconButton icon={Trash2} label={`Remove ${v.name}`} onClick={onRemove} />
      </div>
      {similar.length > 0 && (
        <p className="mt-3 flex items-start gap-2 rounded-lg border !border-blocked/50 bg-blocked/8 px-3 py-2">
          <AlertTriangle size={16} className="mt-0.5 shrink-0 text-blocked" aria-hidden />
          <span>You may have this already: {similar.map((c, i) => <span key={c.id}>{i > 0 && ', '}<Link className="link" to={`/cases/${c.id}`} target="_blank">{c.id}</Link> {c.name}</span>)}</span>
        </p>
      )}
      {v.assumptions.length > 0 && (
        <div className="mt-3 rounded-lg border bg-sunken px-3 py-2">
          <p className="font-semibold">Assumed, because the requirement does not say it</p>
          <ul className="list-disc pl-5">{v.assumptions.map((a) => <li key={a}>{a}</li>)}</ul>
        </div>
      )}
      {editing ? (
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <TextField className="sm:col-span-2" label="Test case name" required value={v.name} onChange={set('name')} />
          <TextArea label="Preconditions" rows={2} value={v.preconditions} onChange={set('preconditions')} />
          <TextArea label="Test data" rows={2} value={v.testData} onChange={set('testData')} />
          <SelectField label="Importance" options={IMPORTANCE} value={v.importance} onChange={set('importance')} />
          <SelectField label="Priority" options={PRIORITIES} value={v.priority} onChange={set('priority')} />
          <div className="sm:col-span-2"><StepsEditor value={v.steps} onChange={set('steps')} showActual={false} allowShared={false} /></div>
        </div>
      ) : (
        <div className="mt-4 sm:pl-7">
          {(v.preconditions || v.testData) && <Details className="mb-4 sm:grid-cols-2" items={[['Preconditions', v.preconditions], ['Test data', v.testData]]} />}
          <ol className="divide-y divide-line rounded-xl border">
            {v.steps.map((s, i) => (
              <li key={s.id} className="flex items-start gap-3 px-4 py-3">
                <StepNumber n={i + 1} />
                <div className="grid min-w-0 flex-1 gap-x-6 gap-y-1 pt-0.5 md:grid-cols-2"><p className="font-medium break-words">{s.action}</p><p className="break-words text-muted">{s.expected || 'No expected result'}</p></div>
              </li>
            ))}
          </ol>
        </div>
      )}
    </article>
  );
}
