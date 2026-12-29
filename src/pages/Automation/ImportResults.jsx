import { useMemo, useRef, useState } from 'react';
import { CheckCircle2, FileUp, FileX, Link2, Upload, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useDropzone } from 'react-dropzone';
import { Button, IconButton } from '../../components/common/Button';
import { DataTable } from '../../components/common/DataTable';
import { EmptyState, NeedsProject } from '../../components/common/Feedback';
import { SelectField, TextField } from '../../components/common/Fields';
import { ConfirmDialog, Modal } from '../../components/common/Overlay';
import { PageHeader, Panel, SearchInput } from '../../components/common/Page';
import { StatusBadge } from '../../components/common/Status';
import { Check, Figures, Notice } from '../../components/import/parts';
import { useAction, useCan, useScope, useUnsavedGuard } from '../../hooks/useApp';
import { readResults, RESULT_FILES } from '../../services/automation/readResults';
import { recordAutomated } from '../../services/executions';
import { combineResults, matchTests } from '../../utils/automation';
import { dayKey, formatDate, plural } from '../../utils/format';

const HOW = { id: 'ID in its name', linked: 'Linked before', name: 'Same name', chosen: 'Chosen by you' };

/** Choose the test case an automated test belongs to. */
function CaseChooser({ test, cases, onChoose, onClose }) {
  const [q, setQ] = useState('');
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const found = cases.filter((c) => { const hay = `${c.id} ${c.name} ${c.module}`.toLowerCase(); return words.every((x) => hay.includes(x)); });
  return (
    <Modal title="Choose the test case" onClose={onClose}>
      <p className="mb-3 break-words"><span className="text-muted">Automated test:</span> {test.name}</p>
      <SearchInput value={q} onChange={setQ} placeholder="Search by name, ID or module" />
      <ul className="mt-3 max-h-80 divide-y divide-line overflow-y-auto rounded-lg border">
        {found.slice(0, 50).map((c) => <li key={c.id}><button type="button" onClick={() => onChoose(c.id)} className="flex w-full gap-3 px-3 py-2.5 text-left -outline-offset-2 hover:bg-sunken"><span className="shrink-0 text-muted">{c.id}</span><span className="min-w-0 break-words">{c.name}</span></button></li>)}
        {!found.length && <li className="px-3 py-2.5 text-muted">No test case matches.</li>}
      </ul>
      {found.length > 50 && <p className="mt-2 text-muted">The first 50 of {found.length}. Type more to narrow them down.</p>}
    </Modal>
  );
}

function Importer() {
  const { accessible, projectId: current } = useScope();
  const all = useScope({ allProjects: true });
  const can = useCan();
  const plan = can('execution.manage');
  const [projectId, setProjectId] = useState(current || accessible[0].id);
  const [file, setFile] = useState(null); // { name, tool, tests }
  const [error, setError] = useState('');
  const [chosen, setChosen] = useState({}); // { [index]: test case ID, or '' for none } where a person decided
  const [choosing, setChoosing] = useState(null);
  const [show, setShow] = useState('all');
  const [place, setPlace] = useState(plan ? 'new' : 'direct');
  const [name, setName] = useState('');
  const [environment, setEnvironment] = useState('');
  const [build, setBuild] = useState('');
  const [mark, setMark] = useState(true);
  const [skipped, setSkipped] = useState(false);
  const [done, setDone] = useState(null);
  const [run, busy] = useAction();
  const [blocker] = useUnsavedGuard(!!file && !done);
  const input = useRef(null);

  const project = accessible.find((p) => p.id === projectId);
  const cases = useMemo(() => all.cases.filter((c) => c.projectId === projectId), [all.cases, projectId]);
  const cycles = all.cycles.filter((c) => c.projectId === projectId && c.status !== 'Completed' && !c.direct);
  const names = new Map(cases.map((c) => [c.id, c.name]));
  const found = useMemo(() => (file ? matchTests(file.tests, cases) : []), [file, cases]);
  const matches = found.map((m, i) => (i in chosen ? { caseIds: chosen[i] ? [chosen[i]] : [], how: chosen[i] ? 'chosen' : '' } : m));
  const combined = file ? combineResults(file.tests, matches) : [];
  const results = combined.filter((r) => skipped || r.status !== 'Skipped');
  const rows = file ? file.tests.map((t, i) => ({ ...t, id: String(i), index: i, ...matches[i] })) : [];
  const missing = rows.filter((r) => !r.caseIds.length).length;
  const visible = rows.filter((r) => (show === 'missing' ? !r.caseIds.length : show === 'failed' ? r.status === 'Fail' : true));

  const open = async (picked) => {
    if (!picked) return;
    setError('');
    try {
      const read = await readResults(picked);
      setFile({ ...read, name: picked.name });
      setChosen({});
      setShow('all');
      setName(`Automated run ${formatDate(dayKey())}`);
      setEnvironment(project.environments[0]?.name || '');
    } catch (e) { setFile(null); setError(e.message); }
  };
  const { getRootProps, getInputProps, isDragActive } = useDropzone({ multiple: false, noClick: true, noKeyboard: true, onDrop: (accepted, rejected) => (rejected.length ? setError('Drop one file at a time.') : open(accepted[0])) });
  const changeProject = (id) => { setProjectId(id); setChosen({}); setPlace(plan ? 'new' : 'direct'); setEnvironment(accessible.find((p) => p.id === id).environments[0]?.name || ''); };

  const submit = async () => {
    setError('');
    if (place === 'new' && (!name.trim() || !environment)) { setError('Enter a name and choose an environment for the new test cycle.'); return; }
    const target = place === 'new' ? { cycle: { name: name.trim(), projectId, environment, build: build.trim() } } : place === 'direct' ? {} : { cycleId: place };
    // A choice is remembered under the name of the test, unless several tests were put on one test case.
    const links = {};
    rows.filter((r) => r.how === 'chosen').forEach((r) => { links[r.caseIds[0]] = r.caseIds[0] in links ? '' : r.name; });
    const saved = await run(() => recordAutomated({ target, source: { tool: file.tool, file: file.name }, results, links, mark }), (r) => `${plural(r.count, 'result')} recorded`);
    if (saved) setDone({ ...saved, passed: results.filter((r) => r.status === 'Pass').length, missing });
  };

  const header = <PageHeader back={{ to: '/automation', label: 'automation' }} title="Import automated results" description="Results are added to the history of your test cases. Earlier results stay as they are." />;
  if (done) {
    return (
      <>
        {header}
        <div className="panel mx-auto max-w-2xl p-6">
          <h2 className="flex items-center gap-2 text-lg font-bold"><CheckCircle2 size={22} className="text-pass" aria-hidden />{plural(done.count, 'result')} recorded</h2>
          <div className="mt-4"><Figures items={[['Passed', done.passed, 'ok'], ['Failed', done.failed, 'error'], ['Not matched', done.missing, 'review']]} /></div>
          <div className="mt-5 flex flex-wrap gap-2">
            {done.cycle ? <Button variant="primary" to={`/execution/${done.cycle.id}`}>Open {done.cycle.name}</Button> : <Button variant="primary" to="/automation">Go to automation</Button>}
            {done.failed > 0 && <Button to={done.cycle ? `/execution/${done.cycle.id}?status=Fail` : '/cases?status=Fail'}>See failed tests</Button>}
            <Button onClick={() => { setDone(null); setFile(null); }}>Import another file</Button>
          </div>
        </div>
      </>
    );
  }
  const columns = [
    { key: 'name', label: 'Automated test', className: 'min-w-64 break-words', render: (r) => <>{r.name}{r.group && <span className="block text-muted">{r.group}</span>}{r.status === 'Fail' && r.message && <span className="mt-1 line-clamp-2 block text-fail" title={r.message}>{r.message}</span>}</> },
    { key: 'status', label: 'Result', render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'caseIds', label: 'Test case', className: 'min-w-60', sort: (r) => r.caseIds[0] || '',
      render: (r) => (r.caseIds.length ? (
        <span className="flex items-start gap-1">
          <span className="min-w-0 flex-1">{r.caseIds.map((id) => <span key={id} className="block"><Link to={`/cases/${id}`} target="_blank" className="link whitespace-nowrap">{id}</Link> {names.get(id)}</span>)}<span className="block text-muted">{HOW[r.how]}</span></span>
          <IconButton icon={Link2} label={`Choose another test case for ${r.name}`} onClick={() => setChoosing(r)} /><IconButton icon={X} label={`Leave out ${r.name}`} onClick={() => setChosen((c) => ({ ...c, [r.index]: '' }))} />
        </span>
      ) : <Button size="sm" icon={Link2} onClick={() => setChoosing(r)}>Choose test case</Button>),
    },
  ];
  return (
    <>
      {header}
      <div className="space-y-5">
        <Panel title="Result file">
          <div className="grid gap-4 sm:grid-cols-[16rem_minmax(0,1fr)]">
            <SelectField label="Project" value={projectId} onChange={changeProject} options={accessible.map((p) => ({ value: p.id, label: p.name }))} />
            <div {...getRootProps({ className: `relative flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-dashed px-5 py-4 ${isDragActive ? '!border-brand bg-brand/8' : '!border-line-strong bg-sunken'}` })}>
              <input {...getInputProps({ 'aria-label': 'Drop a result file', className: 'absolute' })} />
              <input ref={input} type="file" hidden aria-label="Result file" accept={RESULT_FILES} onChange={(e) => { open(e.target.files[0]); e.target.value = ''; }} />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold break-all">{file ? file.name : 'Drop a result file here'}</span>
                <span className="block text-muted">{file ? `${plural(file.tests.length, 'test')}, ${file.tool}` : 'JUnit XML from any tool, such as Playwright, Cypress, Selenium, pytest or Postman (Newman), or the JSON of Playwright.'}</span>
              </span>
              <Button variant={file ? 'secondary' : 'primary'} icon={FileUp} onClick={() => input.current.click()}>{file ? 'Replace' : 'Browse files'}</Button>
            </div>
          </div>
        </Panel>
        {error && <Notice level="error" role="alert">{error}</Notice>}
        {!file && (
          <Panel title="How a test finds its test case">
            <ol className="list-decimal space-y-1 pl-5">
              <li>By the test case ID in the name of the automated test, for example <code className="rounded bg-ink/6 px-1.5 py-0.5">TC-101 A wrong password shows a message</code>. This is the safest way.</li>
              <li>By the name you linked before, or entered as “Name of the automated test” in the test case.</li>
              <li>By exactly the same name as the test case.</li>
            </ol>
            <p className="mt-3 text-muted">For the rest you choose the test case yourself, and TestDeck remembers it.</p>
          </Panel>
        )}
        {file && (
          <>
            <Figures items={[['Passed', rows.filter((r) => r.status === 'Pass').length, 'ok'], ['Failed', rows.filter((r) => r.status === 'Fail').length, 'error'], ['Not matched to a test case', missing, 'review']]} />
            <div className="panel overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b px-5 py-3.5">
                <h2 className="text-[0.9375rem] font-bold">Tests in this file</h2>
                <SelectField label={<span className="sr-only">Show</span>} value={show} onChange={setShow} options={[{ value: 'all', label: `All (${rows.length})` }, { value: 'missing', label: `Not matched (${missing})` }, { value: 'failed', label: `Failed (${rows.filter((r) => r.status === 'Fail').length})` }]} />
              </div>
              <DataTable key={show} caption="Automated tests and their test cases" rows={visible} columns={columns} empty={<EmptyState title="Nothing to show here" />} />
            </div>
            <Panel title="Record the results in">
              <div className="grid gap-4 sm:grid-cols-3">
                <SelectField
                  label="Test cycle" className="sm:col-span-3" value={place} onChange={setPlace}
                  options={[...(plan ? [{ value: 'new', label: 'A new test cycle' }, ...cycles.map((c) => ({ value: c.id, label: `${c.id} ${c.name}` }))] : []), { value: 'direct', label: 'The open cycle each test case is in, or its direct results' }]}
                />
                {place === 'new' && (
                  <>
                    <TextField label="Cycle name" required value={name} onChange={setName} />
                    <SelectField label="Environment" required value={environment} onChange={setEnvironment} placeholder="Choose an environment" options={project.environments.map((e) => e.name)} />
                    <TextField label="Build or version" value={build} onChange={setBuild} />
                  </>
                )}
              </div>
              <div className="mt-4 space-y-3">
                {can('cases.edit') && <Check label="Mark these test cases as Automated" checked={mark} onChange={setMark} />}
                <Check label="Also record tests that were skipped" hint="Usually they were turned off in the script, which says nothing about the feature." checked={skipped} onChange={setSkipped} />
              </div>
            </Panel>
            <div className="panel sticky bottom-3 z-10 flex flex-wrap items-center justify-between gap-3 px-5 py-3 shadow-lg">
              <p>{results.length ? <><span className="font-semibold">{plural(results.length, 'test case')}</span> will get a result.</> : 'Match at least one test to a test case.'}{missing > 0 && <span className="text-muted"> {plural(missing, 'test')} without a test case {missing === 1 ? 'is' : 'are'} left out.</span>}</p>
              <Button variant="primary" icon={Upload} busy={busy} disabled={!results.length} onClick={submit}>Record {plural(results.length, 'result')}</Button>
            </div>
          </>
        )}
      </div>
      {choosing && <CaseChooser test={choosing} cases={cases} onClose={() => setChoosing(null)} onChoose={(id) => { setChosen((c) => ({ ...c, [choosing.index]: id })); setChoosing(null); }} />}
      {blocker.state === 'blocked' && <ConfirmDialog title="Leave without recording?" confirmLabel="Leave" onConfirm={() => blocker.proceed()} onClose={() => blocker.reset()}>The results of {file.name} are not recorded yet.</ConfirmDialog>}
    </>
  );
}

export default function ImportResults() {
  const { accessible } = useScope();
  const can = useCan();
  if (!can('execution.run')) return <EmptyState icon={FileX} title="Your role cannot record results" action={<Button to="/automation">Go to automation</Button>}>Ask an admin if you need access.</EmptyState>;
  if (!accessible.length) return <><PageHeader title="Import automated results" /><div className="panel"><NeedsProject canCreate={can('projects.manage')} /></div></>;
  return <Importer />;
}
