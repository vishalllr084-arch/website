import { useMemo, useState } from 'react';
import { History, RotateCcw } from 'lucide-react';
import { useData } from '../../context/dataStore';
import { useAction, useCan, useLookup } from '../../hooks/useApp';
import { restoreVersion, TRACKED_FIELDS } from '../../services/testCases';
import { formatDateTime } from '../../utils/format';
import { Button } from '../common/Button';
import { EmptyState } from '../common/Feedback';
import { Modal } from '../common/Overlay';

export function VersionHistory({ testCase }) {
  const all = useData((s) => s.versions);
  const versions = useMemo(() => all.filter((v) => v.caseId === testCase.id).sort((a, b) => b.version - a.version), [all, testCase.id]);
  const lookup = useLookup();
  const can = useCan();
  const [open, setOpen] = useState(null);
  const [run, busy] = useAction();

  const show = (field, value) => {
    if (field === 'steps') return value.map((s, i) => `${i + 1}. ${s.action}\n    Expected: ${s.expected}${s.actual ? `\n    Actual: ${s.actual}` : ''}`).join('\n');
    if (field === 'assignedTo') return lookup.userName(value);
    if (field === 'suiteId') return lookup.suiteName(value);
    if (field === 'customFields') return Object.entries(value || {}).map(([name, text]) => `${name}: ${text}`).join('\n') || 'Empty';
    return value || 'Empty';
  };
  if (!versions.length) return <EmptyState icon={History} title="Only one version so far">Each time this test case is edited, the earlier version is kept here.</EmptyState>;
  // What replaced a version is the next one, or the current case.
  const after = open && (versions.find((v) => v.version === open.version + 1)?.snapshot || testCase);
  return (
    <>
      <p className="mb-3">Current version: <span className="font-semibold">{testCase.version}</span></p>
      <ul className="divide-y divide-line rounded-lg border">
        {versions.map((v) => (
          <li key={v.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
            <div><p className="font-semibold">Version {v.version}</p>
              <p className="text-muted">Replaced by {lookup.userName(v.replacedBy)}, {formatDateTime(v.replacedAt)}{v.note && ` (${v.note})`}</p>
              <p>Changed: {v.changes.map((f) => TRACKED_FIELDS[f]).join(', ')}</p>
            </div>
            <Button size="sm" onClick={() => setOpen(v)}>Compare</Button>
          </li>
        ))}
      </ul>
      {open && (
        <Modal
          size="lg" title={`Version ${open.version} compared with version ${open.version + 1}`} onClose={() => setOpen(null)}
          footer={can('cases.edit') && <Button icon={RotateCcw} variant="primary" busy={busy} onClick={async () => { if (await run(() => restoreVersion(testCase.id, open.id), `Version ${open.version} restored`)) setOpen(null); }}>Restore version {open.version}</Button>}
        >
          <div className="space-y-4">
            {open.changes.map((f) => (
              <section key={f}>
                <h3 className="mb-1 font-bold">{TRACKED_FIELDS[f]}</h3>
                {f === 'attachments' ? <p className="text-muted">Attachments changed. Files are not kept in version history.</p> : (
                  <div className="grid gap-2 whitespace-pre-line sm:grid-cols-2">
                    <div className="rounded-lg bg-fail/10 p-2.5"><p className="font-semibold">Version {open.version}</p>{show(f, open.snapshot[f])}</div>
                    <div className="rounded-lg bg-pass/10 p-2.5"><p className="font-semibold">Version {open.version + 1}</p>{show(f, after[f])}</div>
                  </div>
                )}
              </section>
            ))}
          </div>
        </Modal>
      )}
    </>
  );
}
