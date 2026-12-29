import { useState } from 'react';
import { ArrowDown, ArrowUp, BookmarkPlus, Copy, Library, Plus, Trash2 } from 'lucide-react';
import { useData } from '../../context/dataStore';
import { useAction, useCan } from '../../hooks/useApp';
import { saveSharedSteps } from '../../services/library';
import { uid } from '../../utils/format';
import { Button, IconButton } from '../common/Button';
import { TextArea, TextField } from '../common/Fields';
import { FormModal } from '../common/Overlay';
import { Menu } from '../common/Page';
import { StepNumber } from '../common/StepNumber';

export const newStep = () => ({ id: uid(), action: '', expected: '', actual: '' });
/** Fresh IDs, so inserted steps are independent of where they came from. */
export const copySteps = (steps) => steps.map((s) => ({ id: uid(), action: s.action, expected: s.expected, actual: '' }));

export const validSteps = (steps) => {
  if (!steps.length) return 'Add at least one step';
  return steps.some((s) => !s.action.trim() || !s.expected.trim()) ? 'Every step needs an action and an expected result' : undefined;
};

export function StepsEditor({ value, onChange, error, showActual = true, allowShared = true }) {
  const shared = useData((s) => s.sharedSteps);
  const can = useCan();
  const [saving, setSaving] = useState(null); // name typed in the save dialog, or null
  const [run, busy] = useAction();

  const patch = (id, field, text) => onChange(value.map((s) => (s.id === id ? { ...s, [field]: text, ...(field === 'actual' && { actualFrom: 'edit' }) } : s)));
  const insert = (index, steps) => onChange([...value.slice(0, index), ...steps, ...value.slice(index)]);
  const move = (index, by) => {
    const next = [...value];
    [next[index], next[index + by]] = [next[index + by], next[index]];
    onChange(next);
  };
  const problem = (text) => (error && !text.trim() ? 'Fill this in' : undefined);

  return (
    <div>
      {error && <p className="mb-3 text-fail" role="alert">{error}</p>}
      <ol className="space-y-3">
        {value.map((step, i) => (
          <li key={step.id} className="rounded-xl border bg-sunken">
            <div className="flex items-center gap-1 py-2 pr-2 pl-3">
              <span className="mr-auto"><StepNumber n={i + 1} /></span>
              <IconButton icon={ArrowUp} label={`Move step ${i + 1} up`} disabled={i === 0} onClick={() => move(i, -1)} />
              <IconButton icon={ArrowDown} label={`Move step ${i + 1} down`} disabled={i === value.length - 1} onClick={() => move(i, 1)} />
              <IconButton icon={Copy} label={`Duplicate step ${i + 1}`} onClick={() => insert(i + 1, copySteps([step]))} />
              <IconButton icon={Trash2} label={`Delete step ${i + 1}`} onClick={() => onChange(value.filter((s) => s.id !== step.id))} />
            </div>
            <div className={`grid gap-3 px-3 pt-0.5 pb-3 ${showActual ? 'lg:grid-cols-3' : 'md:grid-cols-2'}`}>
              <TextArea label="Test step" required rows={2} value={step.action} error={problem(step.action)} onChange={(v) => patch(step.id, 'action', v)} />
              <TextArea label="Expected result" required rows={2} value={step.expected} error={problem(step.expected)} onChange={(v) => patch(step.id, 'expected', v)} />
              {showActual && <TextArea label="Actual result" rows={2} value={step.actual} onChange={(v) => patch(step.id, 'actual', v)} />}
            </div>
          </li>
        ))}
      </ol>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button icon={Plus} onClick={() => insert(value.length, [newStep()])}>Add step</Button>
        {allowShared && shared.length > 0 && <Menu button={{ label: 'Insert shared steps', icon: Library }} items={shared.map((s) => ({ label: `${s.name} (${s.steps.length})`, onClick: () => insert(value.length, copySteps(s.steps)) }))} />}
        {allowShared && can('library.manage') && <Button variant="ghost" icon={BookmarkPlus} disabled={!!validSteps(value)} onClick={() => setSaving('')}>Save as shared steps</Button>}
      </div>
      {saving !== null && (
        <FormModal
          size="sm" title="Save as shared steps" submitLabel="Save shared steps" busy={busy} onClose={() => setSaving(null)}
          onSubmit={async () => { if (saving.trim() && await run(() => saveSharedSteps(null, { name: saving.trim(), steps: copySteps(value) }), 'Shared steps saved')) setSaving(null); }}
        >
          <TextField label="Name" required autoFocus value={saving} onChange={setSaving} hint={`Saves all ${value.length} steps, without actual results, for use in other test cases.`} />
        </FormModal>
      )}
    </div>
  );
}
