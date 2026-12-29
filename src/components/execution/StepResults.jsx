import { useState } from 'react';
import { Pencil } from 'lucide-react';
import { useAction } from '../../hooks/useApp';
import { Button, IconButton } from '../common/Button';
import { TextArea } from '../common/Fields';
import { Details } from '../common/Page';
import { StatusBadge } from '../common/Status';
import { StepNumber } from '../common/StepNumber';

/**
 * Steps with their expected and actual results. steps: [{ id, action, expected, actual, status? }].
 * onSave({ [step ID]: actual result }) makes the actual results editable. Without it they are only shown.
 */
export function StepResults({ title, steps, onSave }) {
  const [draft, setDraft] = useState(null); // { [step ID]: text } while editing
  const [first, setFirst] = useState(null); // the step to start typing in
  const [save, busy] = useAction();
  const filled = steps.some((s) => s.actual);

  const edit = (id) => { setFirst(id); setDraft(Object.fromEntries(steps.map((s) => [s.id, s.actual || '']))); };
  const submit = async () => {
    const values = Object.fromEntries(Object.entries(draft).map(([id, text]) => [id, text.trim()]));
    if (await save(() => onSave(values), 'Actual results saved')) setDraft(null);
  };
  const actual = (s, i) => {
    if (!onSave) return s.actual || <span className="text-muted">Not recorded</span>;
    if (!s.actual) return <button type="button" className="link" aria-label={`Add actual result of step ${i + 1}`} onClick={() => edit(s.id)}>Add actual result</button>;
    return <span className="flex items-start gap-1"><span className="min-w-0 break-words">{s.actual}</span><IconButton icon={Pencil} size={14} className="-my-1.5" label={`Edit actual result of step ${i + 1}`} onClick={() => edit(s.id)} /></span>;
  };

  return (
    <section>
      <div className="mb-2 flex min-h-9 flex-wrap items-center justify-between gap-2">
        {title && <h2 className="text-base font-bold">{title}</h2>}
        {onSave && !draft && steps.length > 0 && <Button className="ml-auto" icon={Pencil} onClick={() => edit(steps[0].id)}>{filled ? 'Edit actual results' : 'Fill actual results'}</Button>}
      </div>
      <ol className="divide-y divide-line rounded-xl border">
        {steps.map((s, i) => (
          <li key={s.id} className="p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex min-w-0 flex-1 items-start gap-3"><StepNumber n={i + 1} /><p className="pt-0.5 font-semibold">{s.action}</p></div>
              {s.status && <StatusBadge status={s.status} />}
            </div>
            {draft ? (
              <div className="mt-3 grid gap-x-6 gap-y-4 sm:grid-cols-2 sm:pl-10">
                <Details className="content-start" items={[['Expected result', s.expected]]} />
                <TextArea label="Actual result" rows={2} autoFocus={s.id === first} value={draft[s.id] ?? ''} onChange={(v) => setDraft((d) => ({ ...d, [s.id]: v }))} />
              </div>
            ) : <Details className="mt-3 sm:grid-cols-2 sm:pl-10" items={[['Expected result', s.expected], ['Actual result', actual(s, i)]]} />}
          </li>
        ))}
      </ol>
      {draft && (
        <div className="panel sticky bottom-3 z-10 mt-3 flex justify-end gap-2 px-4 py-3 shadow-lg">
          <Button disabled={busy} onClick={() => setDraft(null)}>Cancel</Button>
          <Button variant="primary" busy={busy} onClick={submit}>Save actual results</Button>
        </div>
      )}
    </section>
  );
}
