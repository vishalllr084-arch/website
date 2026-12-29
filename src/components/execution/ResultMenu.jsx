import { useState } from 'react';
import { Bug, ListTodo } from 'lucide-react';
import { useAction, useCan } from '../../hooks/useApp';
import { defectFromCase } from '../../services/defectDrafts';
import { recordCaseResult, recordResult, recordResults, reportDefect } from '../../services/executions';
import { resultFor } from '../../utils/actualResults';
import { RUN_STATUSES } from '../../utils/constants';
import { plural } from '../../utils/format';
import { TextArea } from '../common/Fields';
import { FormModal } from '../common/Overlay';
import { Menu } from '../common/Page';
import { STATUS_STYLE, StatusBadge } from '../common/Status';
import { DefectForm } from '../defects/DefectForm';

const QUESTIONS = { Fail: 'What happened?', Blocked: 'What is blocking it?', Skipped: 'Why is it skipped?' };

function ReasonDialog({ title, status, busy, onClose, onSave }) {
  const [comment, setComment] = useState('');
  const [error, setError] = useState('');
  return (
    <FormModal size="sm" title={title} submitLabel={`Save as ${status}`} busy={busy} onClose={onClose} onSubmit={() => (comment.trim() ? onSave(comment.trim()) : setError('Enter a reason.'))}>
      <TextArea label={QUESTIONS[status]} required rows={3} value={comment} onChange={(v) => { setComment(v); setError(''); }} error={error} />
    </FormModal>
  );
}

/** Already has this status, in the run too. */
const has = ({ run, status }, wanted) => status === wanted && (!run || run.status === wanted);

/** Changes the status of several tests at once. items: [{ testCase, run, status }], run is empty without an open run. */
export function BulkResultMenu({ items, onDone }) {
  const can = useCan();
  const [asking, setAsking] = useState('');
  const [save, busy] = useAction();
  if (!can('execution.run')) return null;
  const record = async (result, note) => {
    const changed = items.filter((i) => !has(i, result));
    const done = await save(() => recordResults(changed.map(({ testCase, run, status }) => ({ caseId: testCase.id, runId: run?.id || null, result: resultFor(testCase, result, status, note) }))), `${plural(changed.length, 'test case')} changed to ${result}`);
    if (done) { setAsking(''); onDone(); }
  };
  return (
    <>
      <Menu
        button={{ label: 'Change status', icon: ListTodo }}
        items={RUN_STATUSES.map((s) => ({ label: s, icon: STATUS_STYLE[s].icon, color: STATUS_STYLE[s].color, disabled: busy, hidden: items.every((i) => has(i, s)), onClick: () => (QUESTIONS[s] ? setAsking(s) : record(s)) }))}
      />
      {asking && <ReasonDialog title={`Mark ${plural(items.length, 'test case')} as ${asking}`} status={asking} busy={busy} onClose={() => setAsking('')} onSave={(note) => record(asking, note)} />}
    </>
  );
}

/** The status of a test, as a menu to change it. Without an open run the result is saved as a direct result. */
export function ResultMenu({ testCase, run, status = run?.status }) {
  const can = useCan();
  const [asking, setAsking] = useState(''); // the result that still needs an explanation
  const [defect, setDefect] = useState(null); // what the defect form starts with, fixed while it is open
  const [save, busy] = useAction();
  if (!can('execution.run')) return <StatusBadge status={status} />;

  const resultOf = (result, note) => resultFor(testCase, result, status, note);
  const record = async (result, note) => {
    const values = resultOf(result, note);
    if (await save(() => (run ? recordResult(run.id, values) : recordCaseResult(testCase.id, values)), `${testCase.id} is now ${result}`)) setAsking('');
  };
  const choose = (result) => (QUESTIONS[result] ? setAsking(result) : record(result));

  const openDefect = () => {
    const failed = ['Fail', 'Blocked'].includes(run ? run.status : status); // then it only needs the defect
    const result = failed ? null : resultOf('Fail');
    const { stepResults, comment: reason } = result || (run?.stepResults.length ? run : resultOf('Fail'));
    setDefect({
      draft: defectFromCase(testCase, { run, stepResults, comment: reason }),
      fromTest: {
        note: result && `Saving this also marks ${testCase.id} as Fail.`,
        save: (values) => reportDefect(values, run?.id || null, result),
        message: (d) => `${d.id} reported${result ? `, ${testCase.id} is now Fail` : ''}`,
      },
    });
  };

  return (
    <>
      <Menu
        items={[...RUN_STATUSES.map((s) => ({ label: s, icon: STATUS_STYLE[s].icon, color: STATUS_STYLE[s].color, disabled: busy, hidden: has({ run, status }, s), onClick: () => choose(s) })),
          { label: 'Report defect', icon: Bug, color: 'var(--fail)', disabled: busy, hidden: !can('defects.edit'), onClick: openDefect }]}
        button={{ content: <StatusBadge status={status} />, ariaLabel: `Change status of ${testCase.id}, now ${status}` }}
      />
      {asking && <ReasonDialog title={`Mark ${testCase.id} as ${asking}`} status={asking} busy={busy} onClose={() => setAsking('')} onSave={(note) => record(asking, note)} />}
      {defect && <DefectForm {...defect} onClose={() => setDefect(null)} />}
    </>
  );
}
