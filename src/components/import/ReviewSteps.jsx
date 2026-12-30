import { useMemo, useState } from 'react';
import { Check as CheckIcon, Download, Pencil, SearchX, Trash2, Undo2 } from 'lucide-react';
import { useAction } from '../../hooks/useApp';
import { countRecords, describeOutcome, DUPLICATE_RULES, groupMessages, isDuplicate, rowList } from '../../services/import/check';
import { downloadErrorReport, needsReport } from '../../services/import/commit';
import { plural } from '../../utils/format';
import { Button, IconButton } from '../common/Button';
import { DataTable } from '../common/DataTable';
import { EmptyState } from '../common/Feedback';
import { SelectField } from '../common/Fields';
import { SearchInput, Tabs } from '../common/Page';
import { StatusBadge, Tag } from '../common/Status';
import { Block, Check, Figures, LEVELS, Message, Notice } from './parts';
import { RecordEditor } from './RecordEditor';

/* ---------- Step 3: preview ---------- */

const levelOf = (r) => (r.outcome === 'removed' ? 'removed' : r.errors.length ? 'error' : r.review.length ? 'review' : r.outcome === 'duplicate' ? 'duplicate' : 'ok');
/** What happens to a field the file does not fill in. */
const Unset = ({ r }) => <span className="text-muted">{r.outcome === 'update' || (r.match && r.outcome === 'duplicate') ? 'No change' : 'Default'}</span>;
const FILTERS = {
  all: () => true, valid: (r) => r.outcome !== 'removed' && !r.errors.length, invalid: (r) => r.outcome === 'failed',
  review: (r) => r.outcome !== 'removed' && !r.errors.length && r.review.length > 0, duplicates: isDuplicate, removed: (r) => r.outcome === 'removed',
};

export function PreviewStep({ records, context, newModules, onChange, filter, onFilter }) {
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState([]);
  const [editing, setEditing] = useState(null);
  const counts = countRecords(records);
  const rows = useMemo(() => records.filter(FILTERS[filter]).filter((r) => !q || `${r.row} ${r.values.id || ''} ${r.values.name || ''} ${r.values.module || ''}`.toLowerCase().includes(q.toLowerCase())), [records, filter, q]);
  const selected = picked.filter((k) => rows.some((r) => r.key === k && r.outcome !== 'removed'));
  const patch = (keys, values) => { onChange(keys, values); setPicked([]); };

  const columns = [
    { key: 'row', label: 'Row', className: 'text-muted' },
    {
      key: 'name', label: 'Test Case Name', className: 'min-w-72 align-top', sort: (r) => r.values.name,
      render: (r) => (
        <div className={r.outcome === 'removed' ? 'opacity-60' : ''}>
          <p className="font-semibold">{r.values.name || r.match?.name || <span className="text-fail">No name</span>}</p>
          {r.outcome !== 'removed' && [...r.errors.map((t) => ['error', t]), ...r.review.map((t) => ['review', t])].map(([level, t]) => <Message key={t} level={level}>{t}</Message>)}
          {r.outcome !== 'removed' && r.notes.map((t) => <p key={t} className="text-muted">{t}</p>)}
        </div>
      ),
    },
    { key: 'module', label: 'Module', className: 'whitespace-nowrap', sort: (r) => r.data.module || r.values.module, render: (r) => r.data.module || r.values.module || r.match?.module || <span className="text-muted">Not set</span> },
    { key: 'steps', label: 'Steps', align: 'right', sort: (r) => r.steps.length, render: (r) => r.steps.length },
    { key: 'importance', label: 'Importance', sort: (r) => r.data.importance, render: (r) => (r.data.importance ? <Tag>{r.data.importance}</Tag> : <Unset r={r} />) },
    { key: 'priority', label: 'Priority', sort: (r) => r.data.priority, render: (r) => (r.data.priority ? <Tag>{r.data.priority}</Tag> : <Unset r={r} />) },
    { key: 'status', label: 'Status', sort: (r) => r.data.status, render: (r) => (r.data.status ? <StatusBadge status={r.data.status} /> : <Unset r={r} />) },
    {
      key: 'outcome', label: 'Import', className: 'whitespace-nowrap', sort: (r) => r.outcome,
      render: (r) => { const { icon: Icon, color } = LEVELS[levelOf(r)]; return <span className="inline-flex items-center gap-2"><Icon size={16} className={color} aria-hidden />{describeOutcome(r)}</span>; },
    },
    {
      key: 'actions', label: 'Actions', sort: false, align: 'right', className: 'whitespace-nowrap',
      render: (r) => (r.outcome === 'removed' ? <IconButton icon={Undo2} label={`Put back row ${r.row}`} onClick={() => patch([r.key], { removed: false })} /> : (
        <>
          {r.review.length > 0 && !r.errors.length && <IconButton icon={CheckIcon} label={`Mark row ${r.row} as checked`} onClick={() => patch([r.key], { review: [], checked: true })} />}
          <IconButton icon={Pencil} label={`Edit row ${r.row}`} onClick={() => setEditing(r)} />
          <IconButton icon={Trash2} label={`Remove row ${r.row}`} onClick={() => patch([r.key], { removed: true })} />
        </>
      )),
    },
  ];
  return (
    <div className="space-y-4">
      <p role="status"><strong>{counts.valid}</strong> valid, <strong>{counts.invalid}</strong> invalid, <strong>{counts.duplicates}</strong> {counts.duplicates === 1 ? 'duplicate' : 'duplicates'}. Nothing is saved until you confirm the import.</p>
      {newModules.length > 0 && <Message level="note">{plural(newModules.length, 'new module')} will be added to Settings: {newModules.join(', ')}. You can change this in the next step.</Message>}
      <div className="overflow-hidden rounded-xl border">
        <Tabs className="px-5" value={filter} onChange={(f) => { onFilter(f); setPicked([]); }} tabs={[
          { id: 'all', label: 'All', count: counts.total }, { id: 'valid', label: 'Valid', count: counts.valid }, { id: 'invalid', label: 'Invalid', count: counts.invalid },
          { id: 'review', label: 'To check', count: counts.review }, { id: 'duplicates', label: 'Duplicates', count: counts.duplicates }, ...(counts.removed ? [{ id: 'removed', label: 'Removed', count: counts.removed }] : []),
        ]} />
        <div className="flex flex-wrap items-center gap-2 border-b px-5 py-3">
          {selected.length ? <><span className="mr-2 font-semibold">{selected.length} selected</span><Button icon={Trash2} onClick={() => patch(selected, { removed: true })}>Remove selected</Button><Button variant="ghost" onClick={() => setPicked([])}>Clear selection</Button></>
            : <SearchInput className="w-full sm:w-72" value={q} onChange={setQ} placeholder="Search records" />}
        </div>
        <DataTable caption="Records in the file" rowKey="key" rows={rows} columns={columns} selection={{ selected, onChange: setPicked }} empty={<EmptyState icon={SearchX} title="No records here">Choose another tab or clear the search.</EmptyState>} />
      </div>
      {editing && <RecordEditor record={editing} context={context} onClose={() => setEditing(null)} onSave={(values) => { onChange([editing.key], { ...values, review: [], notes: [], edited: true }); setEditing(null); }} />}
    </div>
  );
}

/* ---------- Step 4: validate ---------- */

function Groups({ groups, level, onShow }) {
  return (
    <ul className="divide-y divide-line rounded-xl border">
      {groups.map((g) => (
        <li key={g.text} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 px-4 py-3">
          <div className="min-w-0 flex-1"><Message level={level}>{g.text}</Message><p className="pl-6 text-muted">{rowList(g.rows)}</p></div>
          {onShow && <Button size="sm" onClick={onShow}>Show</Button>}
        </li>
      ))}
    </ul>
  );
}

export function ValidateStep({ records, rules, onRules, destination, unknownModules, canCreateModules, target, onTarget, onShow, blocked }) {
  const counts = countRecords(records);
  const errors = groupMessages(records, 'errors');
  const review = groupMessages(records.filter((r) => !r.errors.length), 'review');
  const duplicates = records.filter(isDuplicate);
  return (
    <div className="space-y-7">
      <Figures items={[['Valid', counts.valid, 'ok'], ['Invalid', counts.invalid, 'error'], ['Duplicates', counts.duplicates, 'duplicate']]} />
      {blocked && <Notice level="error" role="alert">Fix or remove the invalid records, or choose “Import only valid records”.</Notice>}
      <Block title="Records with errors">
        {errors.length ? <Groups groups={errors} level="error" onShow={() => onShow('invalid')} /> : <Message level="ok">Every record has the required fields.</Message>}
        {unknownModules.length > 0 && canCreateModules && (
          <div className="mt-3"><Check label={`Add ${plural(unknownModules.length, 'new module')} to Settings`} hint={unknownModules.join(', ')} checked={target.createModules} onChange={(createModules) => onTarget({ createModules })} /></div>
        )}
      </Block>
      <Block title="Import settings">
        <div className="space-y-4">
          {destination}
          <SelectField className="sm:w-80" label="When a test case already exists" value={rules.duplicates} onChange={(v) => onRules({ duplicates: v })} options={DUPLICATE_RULES} hint="Found by ID first, then by name. Updates keep the earlier version in the version history, and empty cells change nothing." />
          <Check label="Import only valid records" checked={rules.onlyValid} onChange={(onlyValid) => onRules({ onlyValid })} hint="Records with errors are left out and listed in the error report. Turn this off to stop until every error is fixed." />
        </div>
      </Block>
      {review.length > 0 && <Block title="Please check" hint="These can be imported, but a value was guessed or left out."><Groups groups={review} level="review" onShow={() => onShow('review')} /></Block>}
      {duplicates.length > 0 && (
        <Block title="Duplicates">
          <ul className="max-h-72 divide-y divide-line overflow-y-auto rounded-xl border">
            {duplicates.map((r) => <li key={r.key} className="px-4 py-2.5"><p className="font-semibold">Row {r.row}: {r.values.name || r.values.id}</p><p className="text-muted">{r.repeats || `Same ${r.matchedBy} as ${r.match.id}, ${r.match.name}`}</p></li>)}
          </ul>
        </Block>
      )}
    </div>
  );
}

/* ---------- Step 5: confirm ---------- */

export function ConfirmStep({ records, file, projectName, suiteName, enhancement, newModules, error, busy }) {
  const c = countRecords(records);
  return (
    <div className="space-y-6" aria-busy={busy}>
      <p className="max-w-2xl text-base"><strong>{file.name}</strong> will be imported into <strong>{projectName}</strong>{suiteName && <>, suite <strong>{suiteName}</strong></>}{enhancement && <>, enhancement <strong>{enhancement}</strong></>}.</p>
      <Figures items={[['New test cases', c.create, 'ok'], ['Test cases to update', c.update, 'ok'], ['Duplicates to skip', c.duplicate, 'duplicate'], ['Invalid, left out', c.failed, 'error'], ['Removed by you', c.removed, 'removed'], ['Records in the file', c.total]]} />
      <div className="space-y-2">
        {c.review > 0 && <Message level="review">{plural(c.review, 'record')} still {c.review === 1 ? 'has' : 'have'} a value to check. You can go back, or fix {c.review === 1 ? 'it' : 'them'} after the import.</Message>}
        {newModules.length > 0 && <Message level="note">New modules: {newModules.join(', ')}</Message>}
        <Message level="note">All records are saved together. If saving fails, no test case is changed.</Message>
      </div>
      {error && <Notice level="error" role="alert">{error}</Notice>}
    </div>
  );
}

/* ---------- Step 6: summary, also used by the history ---------- */

export function ImportResult({ entry }) {
  const [run, busy] = useAction();
  const { counts } = entry;
  const problems = entry.rows.filter((r) => ['Failed', 'Duplicate', 'Skipped'].includes(r.result));
  return (
    <div className="space-y-6">
      <Figures items={[['Records uploaded', counts.total], ['Imported', counts.created, 'ok'], ['Updated', counts.updated, 'ok'], ['Skipped', counts.skipped, 'removed'], ['Duplicates', counts.duplicates, 'duplicate'], ['Failed', counts.failed, 'error']]} />
      {needsReport(entry) && (
        <Block title="Not imported">
          <Button icon={Download} busy={busy} className="mb-3" onClick={() => run(() => downloadErrorReport(entry), 'Error report downloaded')}>Download error report</Button>
          <ul className="max-h-80 divide-y divide-line overflow-y-auto rounded-xl border">
            {problems.slice(0, 200).map((r, i) => <li key={`${r.row}-${i}`} className="px-4 py-2.5"><p className="font-semibold">Row {r.row}: {r.name || r.fileId || 'No name'}</p><p className="text-muted">{r.result}. {r.reasons.join('. ')}</p></li>)}
          </ul>
          {problems.length > 200 && <p className="mt-2 text-muted">The first 200 are shown. The report has all {problems.length}.</p>}
        </Block>
      )}
    </div>
  );
}
