import { useEffect, useMemo, useRef, useState } from 'react';
import { Bug, ChevronLeft, ChevronRight, FileX, RotateCcw } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Attachments } from '../../components/common/Attachments';
import { Button } from '../../components/common/Button';
import { EmptyState } from '../../components/common/Feedback';
import { TextArea } from '../../components/common/Fields';
import { Details, PageHeader, Panel } from '../../components/common/Page';
import { STATUS_STYLE, StatusBadge, Tag } from '../../components/common/Status';
import { StepNumber } from '../../components/common/StepNumber';
import { DefectForm } from '../../components/defects/DefectForm';
import { DefectStatusMenu } from '../../components/defects/DefectStatus';
import { AutomatedBy } from '../../components/execution/AutomatedBy';
import { ResultMenu } from '../../components/execution/ResultMenu';
import { StepResults } from '../../components/execution/StepResults';
import { useAction, useCan, useLookup, useScope } from '../../hooks/useApp';
import { defectFromCase } from '../../services/defectDrafts';
import { recordResult, saveActualResults } from '../../services/executions';
import { asExpected } from '../../utils/actualResults';
import { DONE_STATUSES, RESULT_STATUSES, RUN_STATUSES } from '../../utils/constants';
import { formatDateTime } from '../../utils/format';

/** The overall result the steps point to. The tester can still choose another. */
function suggest(steps) {
  if (steps.some((s) => s.status === 'Fail')) return 'Fail';
  if (steps.some((s) => s.status === 'Blocked')) return 'Blocked';
  return steps.length && steps.every((s) => s.status === 'Pass') ? 'Pass' : '';
}

const KEYS = { p: 'Pass', f: 'Fail', b: 'Blocked', s: 'Skipped' };

/** oneLine: scrolls sideways on phones instead of taking more lines. */
function StatusChoice({ value, onChange, options, label, oneLine }) {
  return (
    <div role="radiogroup" aria-label={label} className={`flex flex-wrap gap-1.5 ${oneLine ? 'max-sm:-mx-5 max-sm:flex-nowrap max-sm:overflow-x-auto max-sm:px-5 max-sm:py-1 max-sm:[scrollbar-width:none]' : ''}`}>
      {options.map((s) => {
        const { icon: Icon, color, cell } = STATUS_STYLE[s];
        const on = value === s;
        return (
          <button key={s} type="button" role="radio" aria-checked={on} onClick={() => onChange(on ? '' : s)} className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-3 font-semibold ${on ? (s === 'Not Executed' ? 'bg-idle text-white' : cell) : 'border !border-line-strong bg-surface hover:bg-sunken'}`}>
            <Icon size={14} strokeWidth={3} style={on ? undefined : { color }} aria-hidden />{s}
          </button>
        );
      })}
    </div>
  );
}

function RunForm({ run, testCase, next, onSaved, onCancel }) {
  const [steps, setSteps] = useState(() => testCase.steps.map((s) => ({ stepId: s.id, action: s.action, expected: s.expected, actual: s.actualFrom === 'edit' ? s.actual : '', status: 'Not Executed' })));
  const [chosen, setChosen] = useState(null); // null = follow the suggestion
  const [comment, setComment] = useState('');
  const [attachments, setAttachments] = useState([]);
  const [error, setError] = useState('');
  const [save, busy] = useAction();
  const status = chosen ?? suggest(steps);
  const patch = (id, change) => setSteps((list) => list.map((s) => (s.stepId === id ? { ...s, ...change } : s)));

  const submit = async (goNext) => {
    if (!status) { setError('Mark every step, or choose an overall result.'); return; }
    if (['Fail', 'Blocked', 'Skipped'].includes(status) && !comment.trim() && !steps.some((s) => s.actual.trim())) {
      setError(status === 'Skipped' ? 'Say why it is skipped, in the comment.' : 'Describe what happened, in a step’s actual result or in the comment.');
      return;
    }
    // A plain pass means the step did what was expected, so record that as the actual result.
    const stepResults = steps.map((s) => ({ ...s, actual: s.actual.trim() || (s.status === 'Pass' || status === 'Pass' ? asExpected(s) : ''), status: status === 'Pass' && s.status === 'Not Executed' ? 'Pass' : s.status }));
    if (await save(() => recordResult(run.id, { status, stepResults, comment: comment.trim(), attachments }), `${testCase.id} recorded as ${status}`)) onSaved(goNext);
  };

  const choose = (s) => { setChosen(s || null); setError(''); };

  // The letters only work outside of text fields. Ctrl+Enter also works inside them.
  const act = useRef(null);
  useEffect(() => { act.current = { choose, submit: () => !busy && submit(!!next) }; });
  useEffect(() => {
    const onKey = (e) => {
      if (document.querySelector('dialog[open]') || e.altKey) return;
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); act.current.submit(); return; }
      if (e.ctrlKey || e.metaKey || e.repeat || e.target.closest?.('input, textarea, select, [contenteditable], [role="menu"]')) return;
      const result = KEYS[e.key.toLowerCase()];
      if (result) { e.preventDefault(); act.current.choose(result); }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  return (
    <>
      <Panel title="Steps" actions={<Button size="sm" onClick={() => setSteps((l) => l.map((s) => ({ ...s, status: 'Pass' })))}>Pass all steps</Button>}>
        <ol className="space-y-3">
          {steps.map((s, i) => (
            <li key={s.stepId} className="rounded-xl border p-4">
              <div className="flex items-start gap-3"><StepNumber n={i + 1} /><p className="pt-0.5 font-semibold">{s.action}</p></div>
              <p className="mt-2"><span className="text-muted">Expected result:</span> {s.expected}</p>
              <TextArea className="mt-3" label="Actual result" rows={2} value={s.actual} onChange={(v) => patch(s.stepId, { actual: v })} />
              <div className="mt-2.5"><StatusChoice label={`Result of step ${i + 1}`} value={s.status} options={RESULT_STATUSES} onChange={(v) => patch(s.stepId, { status: v || 'Not Executed' })} /></div>
            </li>
          ))}
        </ol>
      </Panel>
      <Panel title="Comment and screenshots">
        <div className="space-y-4">
          <TextArea label="Comment" rows={3} value={comment} onChange={setComment} />
          <div><h3 className="mb-1 font-semibold">Screenshots and files</h3><Attachments label="Add screenshots" value={attachments} onChange={setAttachments} /></div>
        </div>
      </Panel>
      {/* Stays in view, so the result can be set without scrolling past the steps. */}
      <div className="panel sticky bottom-3 z-10 space-y-2 overflow-hidden px-5 py-3 shadow-lg">
        {error && <p role="alert" className="text-fail">{error}</p>}
        <div className="flex min-w-0 items-center gap-4 max-sm:block">
          <span className="font-bold max-sm:hidden">Result</span>
          <StatusChoice oneLine label="Overall result" value={status} options={RUN_STATUSES.filter((s) => s !== 'Not Executed')} onChange={choose} />
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <p className="min-w-0 flex-1 text-xs leading-6 text-muted max-lg:hidden">{Object.entries(KEYS).map(([k, s]) => <span key={k} className="mr-3 whitespace-nowrap"><kbd className="rounded border !border-line-strong px-1.5 font-sans">{k.toUpperCase()}</kbd> {s}</span>)}<span className="whitespace-nowrap"><kbd className="rounded border !border-line-strong px-1.5 font-sans">Ctrl Enter</kbd> Save</span></p>
          <div className="ml-auto flex flex-wrap justify-end gap-2">
            {onCancel && <Button onClick={onCancel}>Cancel</Button>}
            <Button variant={next ? 'secondary' : 'primary'} busy={busy} onClick={() => submit(false)}>Save result</Button>
            {next && <Button variant="primary" busy={busy} onClick={() => submit(true)}>Save and open next</Button>}
          </div>
        </div>
      </div>
    </>
  );
}

function ResultView({ entry, userName, onSave }) {
  return (
    <div className="space-y-4">
      <AutomatedBy result={entry} />
      {entry.stepResults.length > 0 && <StepResults title="Steps" steps={entry.stepResults.map((s) => ({ ...s, id: s.stepId }))} onSave={onSave} />}
      {entry.comment && <p className="break-words whitespace-pre-line"><span className="font-semibold">Comment:</span> {entry.comment}</p>}
      {entry.attachments?.length > 0 && <Attachments value={entry.attachments} />}
      <p className="text-muted">Recorded by {userName(entry.by)} on {entry.environment}, {formatDateTime(entry.at)}{entry.editedAt && `. Actual results edited by ${userName(entry.editedBy)}, ${formatDateTime(entry.editedAt)}`}</p>
    </div>
  );
}

function RunPage({ run, cycle, testCase, queue }) {
  const navigate = useNavigate();
  const { userName } = useLookup();
  const { defects } = useScope({ allProjects: true });
  const can = useCan();
  const [again, setAgain] = useState(false);
  const [reporting, setReporting] = useState(false);
  const recorded = RESULT_STATUSES.includes(run.status);
  const open = cycle.status !== 'Completed';
  const execute = can('execution.run') && open;
  const index = queue.findIndex((r) => r.id === run.id);
  const link = (r) => `/execution/${cycle.id}/run/${r.id}`;
  const next = [...queue.slice(index + 1), ...queue.slice(0, index)].find((r) => !DONE_STATUSES.includes(r.status));
  const latest = run.history.filter((h) => RESULT_STATUSES.includes(h.status)).at(-1);
  const linked = defects.filter((d) => d.caseId === testCase.id);
  const history = [...run.history].reverse();

  return (
    <>
      <PageHeader
        back={{ to: `/execution/${cycle.id}`, label: cycle.name }} title={testCase.name}
        actions={(
          <>
            <Button icon={ChevronLeft} aria-label="Previous test" disabled={index <= 0} onClick={() => navigate(link(queue[index - 1]))}>Previous</Button>
            <span className="self-center text-muted">{index + 1} of {queue.length}</span>
            <Button aria-label="Next test" disabled={index >= queue.length - 1} onClick={() => navigate(link(queue[index + 1]))}>Next<ChevronRight size={16} aria-hidden /></Button>
          </>
        )}
      >
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1"><Link className="link" to={`/cases/${testCase.id}`}>{testCase.id}</Link>{execute && !again && run.status !== 'Not Executed' ? <ResultMenu testCase={testCase} run={run} /> : <StatusBadge status={run.status} />}<Tag>{testCase.priority}</Tag><span>{testCase.module}</span><span className="text-muted">Assigned to {userName(run.assignedTo)}</span></div>
      </PageHeader>
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_22rem] xl:grid-rows-[auto_1fr]">
        {/* Above the steps on small screens, beside them on large ones. */}
        <Panel title="Before you start" className="xl:col-start-2"><Details className="grid-cols-1 sm:grid-cols-3 xl:grid-cols-1" items={[['Environment', `${cycle.environment}, build ${cycle.build || 'not set'}`], ['Preconditions', testCase.preconditions], ['Test data', testCase.testData]]} /></Panel>
        <div className="min-w-0 space-y-5 xl:col-start-1 xl:row-span-2 xl:row-start-1">
          {recorded && !again ? (
            <Panel
              title="Latest result"
              actions={(
                <>
                  {can('defects.edit') && run.status !== 'Pass' && <Button icon={Bug} onClick={() => setReporting(true)}>Report defect</Button>}
                  {execute && <Button variant="primary" icon={RotateCcw} onClick={() => setAgain(true)}>Run again</Button>}
                </>
              )}
            >
              <ResultView entry={latest} userName={userName} onSave={execute ? (actuals) => saveActualResults(testCase.id, actuals, run.id) : undefined} />
              {!open && <p className="mt-4 text-muted">This cycle is completed. Reopen it to run this test again.</p>}
            </Panel>
          ) : execute ? (
            <RunForm
              run={run} testCase={testCase} next={next} onCancel={again ? () => setAgain(false) : undefined}
              onSaved={(goNext) => { setAgain(false); if (goNext && next) navigate(link(next)); }}
            />
          ) : (
            <Panel title="Steps"><p className="mb-3 text-muted">{open ? 'Your role can view this test but not record results.' : 'This cycle is completed. Reopen it to record a result.'}</p>
              <ol className="list-decimal space-y-2 pl-5">{testCase.steps.map((s) => <li key={s.id}>{s.action}<p className="text-muted">Expected result: {s.expected}</p></li>)}</ol>
            </Panel>
          )}
        </div>
        <div className="space-y-5 xl:col-start-2">
          <Panel title="Linked defects">
            {linked.length ? <ul className="space-y-2">{linked.map((d) => <li key={d.id}><Link className="link" to={`/defects/${d.id}`}>{d.id}</Link> {d.title}<div className="mt-1"><DefectStatusMenu defect={d} /></div></li>)}</ul> : <p className="text-muted">None reported.</p>}
          </Panel>
          <Panel title="Run history">
            {history.length ? (
              <ul className="space-y-3">
                {history.map((h) => (
                  <li key={h.id}>
                    <details>
                      <summary className="flex flex-wrap items-center gap-2"><StatusBadge status={h.status} /><span className="text-muted">{userName(h.by)}, {formatDateTime(h.at)}</span></summary>
                      <div className="mt-2">
                        {h.stepResults.map((s, i) => <p key={s.stepId} className="mt-1"><span className="font-semibold">{i + 1}. {s.status}:</span> {s.actual || 'No actual result'}</p>)}
                        <AutomatedBy result={h} />
                        {h.comment && <p className="mt-1 break-words whitespace-pre-line">{h.comment}</p>}
                        {h.attachments?.length > 0 && <div className="mt-2"><Attachments value={h.attachments} /></div>}
                      </div>
                    </details>
                  </li>
                ))}
              </ul>
            ) : <p className="text-muted">Not run yet.</p>}
          </Panel>
        </div>
      </div>
      {reporting && <DefectForm draft={defectFromCase(testCase, { run, stepResults: latest.stepResults, comment: latest.comment, attachments: latest.attachments, environment: cycle.environment, build: cycle.build })} onClose={() => setReporting(false)} />}
    </>
  );
}

export default function RunTest() {
  const { cycleId, runId } = useParams();
  const { cycles, runs, cases } = useScope({ allProjects: true });
  const cycle = cycles.find((c) => c.id === cycleId);
  const run = runs.find((r) => r.id === runId);
  const testCase = run && cases.find((c) => c.id === run.caseId);
  const queue = useMemo(() => runs.filter((r) => r.cycleId === cycleId), [runs, cycleId]);
  if (!cycle || !run || !testCase) return <EmptyState icon={FileX} title="This test was not found" action={<Button to={cycle ? `/execution/${cycleId}` : '/execution'}>Go to test execution</Button>}>It may have been removed from the cycle.</EmptyState>;
  return <RunPage key={runId} {...{ run, cycle, testCase, queue }} />;
}
