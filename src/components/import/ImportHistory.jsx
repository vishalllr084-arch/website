import { useMemo, useState } from 'react';
import { Download, Eye, History } from 'lucide-react';
import { useData } from '../../context/dataStore';
import { useAction, useLookup, useScope } from '../../hooks/useApp';
import { DUPLICATE_RULES } from '../../services/import/check';
import { downloadErrorReport, needsReport } from '../../services/import/commit';
import { fileSize, formatDateTime } from '../../utils/format';
import { DataTable } from '../common/DataTable';
import { EmptyState } from '../common/Feedback';
import { Modal } from '../common/Overlay';
import { Details, Menu } from '../common/Page';
import { Person, Tag } from '../common/Status';
import { ImportResult } from './ReviewSteps';

/** Imports into the projects the person can see. */
export function useImports() {
  const { projects } = useScope();
  const imports = useData((s) => s.imports);
  return useMemo(() => { const ids = new Set(projects.map((p) => p.id)); return imports.filter((i) => ids.has(i.projectId)); }, [imports, projects]);
}

export function ImportHistory() {
  const imports = useImports();
  const lookup = useLookup();
  const [openId, setOpenId] = useState(null);
  const [run] = useAction();
  const entry = imports.find((i) => i.id === openId);
  const columns = [
    { key: 'fileName', label: 'File Name', className: 'min-w-48 font-semibold', render: (r) => <button type="button" className="text-left break-all hover:text-brand hover:underline" onClick={() => setOpenId(r.id)}>{r.fileName}</button> },
    { key: 'at', label: 'Import Date', className: 'whitespace-nowrap', render: (r) => formatDateTime(r.at) },
    { key: 'userId', label: 'Imported By', sort: (r) => lookup.userName(r.userId), render: (r) => <Person user={lookup.user(r.userId)} fallback="Deleted user" /> },
    { key: 'total', label: 'Total Records', align: 'right', sort: (r) => r.counts.total, render: (r) => r.counts.total },
    { key: 'successful', label: 'Successful', align: 'right', sort: (r) => r.counts.created + r.counts.updated, render: (r) => r.counts.created + r.counts.updated },
    { key: 'failed', label: 'Failed', align: 'right', sort: (r) => r.counts.failed, render: (r) => r.counts.failed },
    { key: 'status', label: 'Status', render: (r) => <Tag>{r.status}</Tag> },
    {
      key: 'actions', label: 'Actions', sort: false, align: 'right',
      render: (r) => <Menu label={`Actions for ${r.fileName}`} items={[{ label: 'View details', icon: Eye, onClick: () => setOpenId(r.id) }, { label: 'Download error report', icon: Download, hidden: !needsReport(r), onClick: () => run(() => downloadErrorReport(r), 'Error report downloaded') }]} />,
    },
  ];
  return (
    <>
      <DataTable caption="Import history" rows={imports} columns={columns} onRowClick={(r) => setOpenId(r.id)} initialSort={{ key: 'at', desc: true }} empty={<EmptyState icon={History} title="No imports yet">Each file you import is listed here with its results.</EmptyState>} />
      {entry && (
        <Modal size="lg" title={entry.fileName} onClose={() => setOpenId(null)}>
          <div className="space-y-6">
            <Details items={[
              ['Status', <Tag key="s">{entry.status}</Tag>], ['Imported', formatDateTime(entry.at)], ['Imported by', <Person key="p" user={lookup.user(entry.userId)} fallback="Deleted user" />], ['Project', lookup.projectName(entry.projectId)],
              ['Test suite', entry.suiteId ? lookup.suiteName(entry.suiteId) : 'From the file, or none'], ['Existing test cases', DUPLICATE_RULES.find((d) => d.value === entry.rule)?.label], ['File size', fileSize(entry.fileSize)],
            ]} />
            <ImportResult entry={entry} />
          </div>
        </Modal>
      )}
    </>
  );
}
