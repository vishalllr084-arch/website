import { useState } from 'react';
import { AlertTriangle, Bookmark, CheckCircle2, CircleHelp, MinusCircle, RotateCcw, Save, Trash2, UserCheck } from 'lucide-react';
import { useData } from '../../context/dataStore';
import { useAction } from '../../hooks/useApp';
import { deleteMapping, saveMapping } from '../../services/import/commit';
import { IMPORT_FIELDS } from '../../services/import/fields';
import { sampleValues } from '../../services/import/mapping';
import { plural } from '../../utils/format';
import { Button, IconButton } from '../common/Button';
import { Select, SelectField, TextField } from '../common/Fields';
import { ConfirmDialog, FormModal } from '../common/Overlay';
import { Block, Check, Message, Notice, Progress } from './parts';

const MATCH = {
  exact: [CheckCircle2, 'text-pass', 'Recognized'], likely: [AlertTriangle, 'text-blocked', 'Likely, please check'], saved: [Bookmark, 'text-brand', 'From saved mapping'],
  manual: [UserCheck, 'text-brand', 'Chosen by you'], unknown: [CircleHelp, 'text-blocked', 'Not recognized'], unneeded: [MinusCircle, 'text-muted', 'Not needed'],
};
const TARGETS = [{ value: 'ignore', label: 'Do not import' }, { value: 'custom', label: 'Keep as additional field' }, ...IMPORT_FIELDS.map((f) => ({ value: f.id, label: f.label }))];
const GRID = 'grid gap-x-4 gap-y-2 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1.5fr)_14rem_11rem]';

function SavedMappings({ mapping, applied, onApply }) {
  const saved = useData((s) => s.importMappings);
  const [naming, setNaming] = useState(null);
  const [removing, setRemoving] = useState(false);
  const [run, busy] = useAction();
  const current = saved.find((s) => s.id === applied);
  const save = async () => {
    if (!naming.trim()) return;
    const result = await run(() => saveMapping(naming.trim(), mapping), 'Mapping saved');
    if (result) { setNaming(null); onApply(result, true); }
  };
  return (
    <>
      <div className="flex items-end gap-2">
        <SelectField label="Saved mapping" className="min-w-0 flex-1" value={current?.id || ''} onChange={(id) => onApply(saved.find((s) => s.id === id))} disabled={!saved.length} placeholder={saved.length ? 'None, match automatically' : 'None saved yet'} options={saved.map((s) => ({ value: s.id, label: s.name }))} />
        {current && <IconButton icon={Trash2} label={`Delete mapping ${current.name}`} className="mb-0.5" onClick={() => setRemoving(true)} />}
        <Button icon={Save} onClick={() => setNaming(current?.name || '')}>Save mapping</Button>
      </div>
      {naming !== null && (
        <FormModal size="sm" title="Save mapping" submitLabel="Save mapping" busy={busy} onClose={() => setNaming(null)} onSubmit={save}>
          <TextField label="Name" required autoFocus value={naming} onChange={setNaming} hint={saved.some((s) => s.name.toLowerCase() === naming.trim().toLowerCase()) ? 'A mapping with this name exists and will be replaced.' : 'It is applied by itself when a file has the same columns. Everyone who imports can use it.'} />
        </FormModal>
      )}
      {removing && (
        <ConfirmDialog title={`Delete mapping ${current.name}?`} confirmLabel="Delete" busy={busy} onClose={() => setRemoving(false)} onConfirm={async () => { if (await run(() => deleteMapping(current.id).then(() => true), 'Mapping deleted')) { setRemoving(false); onApply(undefined, true); } }}>
          Test cases imported with it are not affected.
        </ConfirmDialog>
      )}
    </>
  );
}

export function MappingStep({ book, tableIndex, onTable, headerRow, onHeaderRow, mapping, onMapping, applied, onApply, onReset, problems, smart, onSmart, ai, onAi, aiReady, aiProgress, edited, showErrors }) {
  const table = book.tables[tableIndex];
  const change = (index, patch) => onMapping(mapping.map((m, i) => (i === index ? { ...m, ...patch, match: 'manual' } : m)));
  const left = mapping.filter((m) => m.target === 'ignore' && m.match !== 'unneeded');
  const rowOptions = table.rows.slice(0, 15).map((r, i) => ({ value: i, label: `Row ${table.numbers[i]}: ${r.filter(Boolean).slice(0, 3).join(', ').slice(0, 50)}` }));

  if (aiProgress) return <div className="mx-auto max-w-md py-16"><Progress {...aiProgress} /><p className="mt-3 text-muted">You can cancel. Nothing has been saved.</p></div>;
  return (
    <div className="space-y-7">
      <Block title="File layout">
        <div className="grid items-end gap-4 lg:grid-cols-3">
          {book.tables.length > 1 && <SelectField label="Sheet or table" value={tableIndex} onChange={(v) => onTable(Number(v))} options={book.tables.map((t, i) => ({ value: i, label: `${t.name} (${plural(t.rows.length, 'row')})` }))} />}
          {table.headerRow == null && <SelectField label="Column names are in" value={headerRow} onChange={(v) => onHeaderRow(Number(v))} options={[...rowOptions, { value: -1, label: 'The file has no column names' }]} />}
          <div className={book.tables.length > 1 && table.headerRow == null ? '' : 'lg:col-span-2'}><SavedMappings {...{ mapping, applied, onApply }} /></div>
        </div>
      </Block>

      <Block title="Match columns" hint="Choose where each column of your file goes. Any layout works.">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <Button icon={RotateCcw} onClick={onReset}>Match automatically</Button>
          {left.length > 0 && <Button onClick={() => onMapping(mapping.map((m) => (left.includes(m) ? { ...m, target: 'custom', match: 'manual' } : m)))}>Keep unmatched columns</Button>}
        </div>
        <div className="overflow-hidden rounded-xl border">
          <div className={`${GRID} border-b bg-sunken px-4 py-2.5 text-[0.8125rem] font-semibold text-muted max-md:hidden`} aria-hidden><span>Column in the file</span><span>Examples</span><span>Goes to</span><span>Match</span></div>
          <ul className="divide-y divide-line">
            {mapping.map((m, i) => {
              const [Icon, color, text] = MATCH[m.match];
              const samples = sampleValues(table, headerRow, i, 2);
              return (
                <li key={m.header} className={`${GRID} items-start px-4 py-3`}>
                  <p className="font-semibold break-words md:pt-1.5">{m.header}</p>
                  <p className="line-clamp-2 min-w-0 break-words text-muted md:pt-1.5">{samples.length ? samples.join(' | ') : 'Empty column'}</p>
                  <div className="space-y-2">
                    <Select aria-label={`${m.header} goes to`} value={m.target} onChange={(target) => change(i, { target })} options={TARGETS} />
                    {m.target === 'custom' && <input className="input" aria-label={`Field name for ${m.header}`} aria-invalid={!m.custom.trim()} value={m.custom} onChange={(e) => change(i, { custom: e.target.value })} />}
                  </div>
                  <p className="flex items-center gap-2 md:pt-1.5"><Icon size={16} className={`shrink-0 ${color}`} aria-hidden />{text}</p>
                </li>
              );
            })}
          </ul>
        </div>
        <div className="mt-3 space-y-2">
          {showErrors && problems.errors.map((e) => <Notice key={e} level="error" role="alert">{e}</Notice>)}
          {problems.notes.map((n) => <Message key={n} level="note">{n}</Message>)}
          {left.length > 0 && <Message level="review">{left.length === 1 ? 'This column will not be imported' : `These ${left.length} columns will not be imported`}: {left.map((m) => m.header).join(', ')}</Message>}
        </div>
      </Block>

      <Block title="Formatting">
        <div className="space-y-4">
          <Check label="Organize steps and names" checked={smart} onChange={onSmart} hint="Splits numbered steps, matches each expected result to its step, and tidies names. Runs in your browser. Guesses are marked for review." />
          <Check
            label="Also use AI" checked={ai && aiReady === true} disabled={aiReady !== true} onChange={onAi}
            hint={aiReady === true ? 'Sends the text of these test cases to the Claude AI service. It improves names, splits unnumbered steps and suggests what is missing. It cannot add results that are not in your file.'
              : aiReady === false ? 'Not set up. An admin can turn it on with an API key on the server. The README explains how.' : 'Checking if it is available'}
          />
        </div>
      </Block>
      {edited && <Notice level="review">You edited or removed records in the preview. Changing anything here reads the file again and discards those edits.</Notice>}
    </div>
  );
}
