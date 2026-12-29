import { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { useAction } from '../../hooks/useApp';
import { enhancementKey, listEnhancements } from '../../utils/enhancements';
import { plural } from '../../utils/format';
import { IconButton } from '../common/Button';
import { CheckList } from '../common/Fields';
import { FormModal } from '../common/Overlay';
import { SearchInput } from '../common/Page';

/** One row per enhancement, which selects all of its test cases. Open it to choose them one by one. */
function EnhancementCheckList({ groups, value, onChange, note, expanded }) {
  const [open, setOpen] = useState([]);
  const all = groups.flatMap((g) => g.cases.map((c) => c.id));
  const picked = new Set(value);
  const allOn = all.every((id) => picked.has(id));
  const setMany = (ids, on) => { const change = new Set(ids); onChange(on ? [...new Set([...value, ...ids])] : value.filter((id) => !change.has(id))); };
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1.5 flex w-full items-center justify-between font-semibold">
        <span>{plural(value.length, 'test case')} selected</span>
        <button type="button" className="link" onClick={() => setMany(all, !allOn)}>{allOn ? 'Clear all' : 'Select all'}</button>
      </legend>
      <ul className="max-h-96 divide-y divide-line overflow-y-auto rounded-lg border border-line-strong bg-surface">
        {groups.map((g) => {
          const ids = g.cases.map((c) => c.id);
          const count = ids.filter((id) => picked.has(id)).length;
          const shown = expanded || open.includes(g.key);
          return (
            <li key={g.key}>
              <div className="flex items-center gap-1 pr-2 hover:bg-sunken">
                <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 py-2.5 pl-3">
                  <input type="checkbox" checked={count === ids.length} ref={(el) => { if (el) el.indeterminate = count > 0 && count < ids.length; }} onChange={() => setMany(ids, count < ids.length)} />
                  <span className="min-w-0 flex-1 truncate font-semibold" title={g.name}>{g.name}</span>
                  <span className="shrink-0 text-muted">{count > 0 && count < ids.length ? `${count} of ${plural(ids.length, 'test case')}` : plural(ids.length, 'test case')}</span>
                </label>
                {!expanded && <IconButton icon={shown ? ChevronDown : ChevronRight} label={`${shown ? 'Hide' : 'Show'} test cases of ${g.name}`} aria-expanded={shown} onClick={() => setOpen((o) => (shown ? o.filter((k) => k !== g.key) : [...o, g.key]))} />}
              </div>
              {shown && (
                <ul className="divide-y divide-line border-t bg-sunken">
                  {g.cases.map((c) => (
                    <li key={c.id}>
                      <label className="flex cursor-pointer items-center gap-3 py-2 pr-3 pl-10 hover:bg-ink/5">
                        <input type="checkbox" checked={picked.has(c.id)} onChange={(e) => setMany([c.id], e.target.checked)} />
                        <span className="min-w-0 flex-1 truncate" title={c.name}>{c.id}  {c.name}</span>
                        <span className="max-w-1/3 shrink-0 truncate text-muted">{note(c)}</span>
                      </label>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
}

/** Choose test cases from a list, by enhancement when they have one. note(case) shows extra text beside a case. */
export function CasePicker({ title, cases, note, submitLabel, onSubmit, onClose, message }) {
  const [q, setQ] = useState('');
  const [ids, setIds] = useState([]);
  const [run, busy] = useAction();
  const words = q.trim().toLowerCase();
  const shown = cases.filter((c) => `${c.id} ${c.name} ${c.module} ${c.enhancement || ''}`.toLowerCase().includes(words));
  const rest = shown.filter((c) => !enhancementKey(c.enhancement));
  const groups = [...listEnhancements(shown), ...(rest.length ? [{ key: '', name: 'No enhancement', cases: rest }] : [])];
  const grouped = shown.length > rest.length;
  // A search for a test case shows what it found. A search for an enhancement only needs the enhancement.
  const expanded = !!words && !groups.every((g) => g.key.includes(words));
  const text = (c) => note?.(c) || c.module;
  const submit = async () => { if (ids.length && await run(() => onSubmit(ids), message(ids.length))) onClose(); };
  return (
    <FormModal size="lg" title={title} submitLabel={submitLabel} busy={busy} onClose={onClose} onSubmit={submit}>
      <SearchInput value={q} onChange={setQ} placeholder="Search by enhancement, name, ID or module" className="mb-3" />
      {grouped
        ? <EnhancementCheckList groups={groups} value={ids} onChange={setIds} note={text} expanded={expanded} />
        : <CheckList label={`${plural(ids.length, 'test case')} selected`} value={ids} onChange={setIds} options={shown.map((c) => ({ value: c.id, label: `${c.id}  ${c.name}`, note: text(c) }))} empty="No test cases to add." />}
    </FormModal>
  );
}
