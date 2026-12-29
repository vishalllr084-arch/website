import { Download } from 'lucide-react';
import { useAction, useCan } from '../../hooks/useApp';
import { Menu } from './Page';

const LABELS = { report: 'Test report (.pdf)', defects: 'Defect report (.pdf)', xlsx: 'Excel (.xlsx)', csv: 'CSV (.csv)', pdf: 'PDF (.pdf)', folders: 'Separate folders (.zip)' };

/** onExport(format) does the work. Hidden from roles that may not export. */
export function ExportMenu({ formats = ['xlsx', 'csv'], onExport, disabled }) {
  const [run] = useAction();
  if (!useCan()('reports.export')) return null;
  return <Menu button={{ label: 'Export', icon: Download }} items={formats.map((f) => ({ label: LABELS[f], disabled, onClick: () => run(() => onExport(f), 'Export downloaded') }))} />;
}
