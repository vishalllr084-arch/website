import { useState } from 'react';
import { useAction } from '../../hooks/useApp';
import { bulkUpdateCases } from '../../services/testCases';
import { enhancementKey } from '../../utils/enhancements';
import { plural } from '../../utils/format';
import { TextField } from '../common/Fields';
import { FormModal } from '../common/Overlay';

/** Names a new enhancement, or renames one: { name, cases }. names: the ones that exist. onDone(name). */
export function EnhancementNameModal({ enhancement, names, onDone, onClose }) {
  const [name, setName] = useState(enhancement?.name || '');
  const [error, setError] = useState('');
  const [run, busy] = useAction();
  const text = name.trim();
  const existing = names.find((n) => enhancementKey(n) === enhancementKey(text) && enhancementKey(n) !== enhancementKey(enhancement?.name));
  const submit = async () => {
    if (!text) { setError('Enter a name.'); return; }
    // Opening the one that exists is what the person wants, not a second one.
    if (!enhancement) { onDone(existing || text); return; }
    if (text === enhancement.name) { onClose(); return; }
    const target = existing || text;
    if (await run(() => bulkUpdateCases(enhancement.cases.map((c) => c.id), { enhancement: target }), `Renamed to ${target}`)) onDone(target);
  };
  const hint = existing
    ? enhancement ? `${existing} already exists. Its test cases and these will be combined.` : `${existing} already exists. It will be opened.`
    : enhancement ? `Changes ${plural(enhancement.cases.length, 'test case')}.` : 'You choose its test cases next.';
  return (
    <FormModal size="sm" title={enhancement ? `Rename ${enhancement.name}` : 'Create enhancement'} submitLabel={enhancement ? 'Rename' : 'Continue'} busy={busy} onClose={onClose} onSubmit={submit}>
      <TextField label="Enhancement name" required autoFocus value={name} onChange={(v) => { setName(v); setError(''); }} error={error} hint={hint} />
    </FormModal>
  );
}
