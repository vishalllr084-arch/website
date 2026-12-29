import { retestResult } from '../../utils/defects';
import { STATUS_STYLE } from '../common/Status';

/** Says how the linked test went after the fix. Shows nothing until it has run. */
export function RetestHint({ defect, latest }) {
  const result = retestResult(defect, latest);
  if (!result) return null;
  const { icon: Icon, color } = STATUS_STYLE[result.status];
  return <span className="mt-1 flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap"><Icon size={13} strokeWidth={3} style={{ color }} aria-hidden />{result.status === 'Pass' ? 'Retest passed' : 'Retest failed'}</span>;
}
