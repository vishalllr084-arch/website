import { useEffect, useRef, useState } from 'react';
import { Check, CircleHelp, Plus, Save, Sparkles, Square } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Button } from '../../components/common/Button';
import { EmptyState, NeedsProject } from '../../components/common/Feedback';
import { Select, SelectField, TextField } from '../../components/common/Fields';
import { ConfirmDialog } from '../../components/common/Overlay';
import { PageHeader, Panel } from '../../components/common/Page';
import { DraftCard } from '../../components/generate/DraftCard';
import { KINDS } from '../../components/generate/kinds';
import { RequirementField } from '../../components/generate/RequirementField';
import { ServiceChoice } from '../../components/generate/ServiceChoice';
import { Notice } from '../../components/import/parts';
import { validSteps } from '../../components/testcases/StepsEditor';
import { useAction, useCan, useModules, useScope, useUnsavedGuard } from '../../hooks/useApp';
import { aiStatus, generateCases, readRequirement } from '../../services/ai';
import { saveGeneratedCases } from '../../services/testCases';
import { enhancementLink, enhancementNames } from '../../utils/enhancements';
import { plural, uid } from '../../utils/format';
import { similarTo } from '../../utils/similar';

const MIN_LENGTH = 20;

/** Seconds since the writing started, so a slow model does not look stuck. */
function Elapsed() {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => { const t = setInterval(() => setSeconds((s) => s + 1), 1000); return () => clearInterval(t); }, []);
  return <span className="tabular-nums" aria-hidden>{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</span>;
}

function Part({ title, children }) {
  return <section className="px-5 py-4"><h2 className="mb-3 text-base font-bold">{title}</h2>{children}</section>;
}

function Generator() {
  const { accessible, projectId: current } = useScope();
  const { cases, suites } = useScope({ allProjects: true });
  const modules = Object.keys(useModules());
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [target, setTarget] = useState(() => ({ projectId: current || accessible[0].id, suiteId: '', module: '', enhancement: params.get('enhancement') || '' }));
  const [requirement, setRequirement] = useState('');
  const [source, setSource] = useState(null); // { name, text } of the file the requirement came from
  const [replacement, setReplacement] = useState(null); // a file that waits for permission to replace the text
  const [kinds, setKinds] = useState(['positive', 'negative', 'boundary']);
  const [count, setCount] = useState('5');
  const [status, setStatus] = useState(null);
  const [provider, setProvider] = useState('');
  const [consent, setConsent] = useState(false);
  const [submitted, setSubmitted] = useState(false); // what is missing shows after the first attempt
  const [error, setError] = useState(''); // from writing or saving, in the review
  const [view, setView] = useState('form'); // or 'review'
  const [writing, setWriting] = useState(null); // { count, written } while the AI is at work
  const [drafts, setDrafts] = useState([]); // [{ key, selected, model, values }]
  const [questions, setQuestions] = useState([]);
  const [editing, setEditing] = useState(null);
  const [run, busy] = useAction();
  const [blocker, allowLeave] = useUnsavedGuard(drafts.length > 0 || !!writing);
  const request = useRef(null);

  const check = async () => {
    setStatus(null);
    const found = await aiStatus();
    setStatus(found);
    setProvider((p) => (found[p] ? p : found.local ? 'local' : found.claude ? 'claude' : ''));
  };
  useEffect(() => { check(); return () => request.current?.abort(); }, []);

  const limit = status?.[provider];
  const projectSuites = suites.filter((s) => s.projectId === target.projectId);
  const inProject = cases.filter((c) => c.projectId === target.projectId);
  const change = (patch) => setTarget((t) => ({ ...t, ...patch }));
  const chosen = drafts.filter((d) => d.selected);
  const length = requirement.trim().length;
  const problems = {
    requirement: length < MIN_LENGTH ? `Describe what to test, in at least ${MIN_LENGTH} characters.`
      : length > limit?.text ? `The text has ${length.toLocaleString()} characters. This service reads up to ${limit.text.toLocaleString()} at a time. Shorten it, or do it in parts.` : '',
    module: target.module ? '' : 'Choose the module the test cases belong to.',
    kinds: kinds.length ? '' : 'Choose at least one kind of test.',
    consent: provider === 'claude' && !consent ? 'Confirm that you may share this text with Anthropic.' : '',
  };
  const errors = submitted ? problems : {};

  const changeRequirement = (text) => { setRequirement(text); if (!text) setSource(null); };
  const applyFile = (file) => { setRequirement(file.text); setSource(file); setReplacement(null); };
  const openFile = async (file) => {
    if (!file) return;
    const text = await run(() => readRequirement(file));
    if (typeof text !== 'string') return;
    const next = { name: file.name, text };
    if (requirement.trim() && requirement !== source?.text) setReplacement(next); else applyFile(next);
  };
  const start = async () => {
    const incomplete = Object.values(problems).some(Boolean);
    setSubmitted(incomplete);
    if (incomplete) {
      setTimeout(() => {
        const field = document.querySelector('main [aria-invalid="true"]');
        field?.focus();
        field?.scrollIntoView({ block: 'nearest' }); // focus alone leaves a tall field half behind the header
      }, 0);
      return;
    }
    setError('');
    const stop = new AbortController();
    request.current = stop;
    const wanted = Math.min(Number(count), limit.count);
    setView('review');
    setQuestions([]);
    setWriting({ count: wanted, written: 0 });
    const existing = [...drafts.map((d) => d.values.name), ...inProject.filter((c) => c.module === target.module).map((c) => c.name)].slice(0, 100);
    try {
      const done = await generateCases({ provider, requirement: requirement.trim(), kinds, count: wanted, module: target.module, enhancement: target.enhancement.trim(), existing }, {
        signal: stop.signal,
        onProgress: (written) => setWriting((w) => w && { ...w, written: Math.max(w.written, written) }),
        onCases: (list) => {
          setWriting((w) => w && { ...w, written: Math.max(w.written, 0) + (provider === 'local' ? list.length : 0) });
          setDrafts((old) => [...old, ...list.map((c) => ({ key: uid(), selected: true, model: limit.model, values: { ...c, steps: c.steps.map((s) => ({ ...s, id: uid(), actual: '' })) } }))]);
        },
      });
      setQuestions(done.questions || []);
    } catch (e) {
      if (!stop.signal.aborted) setError(e.message);
    } finally {
      if (request.current === stop) { request.current = null; setWriting(null); }
    }
  };
  const save = async () => {
    const bad = chosen.find((d) => !d.values.name.trim() || validSteps(d.values.steps));
    if (bad) { setEditing(bad.key); setError(`“${bad.values.name || 'A test case'}” is not complete. It needs a name, and an action and expected result in every step.`); return; }
    setError('');
    const saved = await run(() => saveGeneratedCases({ ...target, enhancement: target.enhancement.trim() }, chosen), (list) => `${plural(list.length, 'test case')} saved`);
    if (!saved) return;
    allowLeave();
    navigate(target.enhancement.trim() ? enhancementLink(target.enhancement.trim()) : `/cases?module=${encodeURIComponent(target.module)}`);
  };

  if (view === 'review') {
    return (
      <>
        <PageHeader
          title="Review the test cases" description="AI can be wrong. Read each one, change what is not right, and save the ones you want."
          actions={!writing && <Button icon={Plus} onClick={() => { setError(''); setView('form'); }}>{drafts.length ? 'Write more' : 'Back to the requirement'}</Button>}
        />
        <div className="space-y-4">
          {writing && (
            <div role="status" className="panel flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4">
              <Sparkles size={20} className="animate-pulse text-brand" aria-hidden />
              <span className="min-w-0 flex-1"><span className="font-semibold">Writing test case {Math.min(writing.written + 1, writing.count)} of up to {writing.count}</span><span className="block text-muted">{provider === 'local' ? 'You can read the finished ones meanwhile. Keep this page open.' : 'They all appear together at the end.'}</span></span>
              <Elapsed />
              <Button icon={Square} onClick={() => request.current?.abort()}>Stop</Button>
            </div>
          )}
          {error && <Notice level="error" role="alert">{error}</Notice>}
          {questions.length > 0 && (
            <Panel title="Unclear in the requirement" description="Ask the person who wrote it, before you rely on these tests.">
              <ul className="space-y-2">{questions.map((q) => <li key={q} className="flex items-start gap-2"><CircleHelp size={16} className="mt-0.5 shrink-0 text-blocked" aria-hidden />{q}</li>)}</ul>
            </Panel>
          )}
          {drafts.map((d, i) => (
            <DraftCard
              key={d.key} draft={d} number={i + 1} editing={editing === d.key} onEdit={(on) => setEditing(on ? d.key : null)}
              similar={similarTo(d.values.name, inProject, (c) => c.name, { least: 0.7, max: 2 })}
              onChange={(patch) => setDrafts((l) => l.map((x) => (x.key === d.key ? { ...x, ...patch } : x)))} onRemove={() => setDrafts((l) => l.filter((x) => x.key !== d.key))}
            />
          ))}
          {!drafts.length && !writing && <div className="panel"><EmptyState icon={Sparkles} title="No test cases were written" action={<Button variant="primary" onClick={() => { setError(''); setView('form'); }}>Change the requirement</Button>}>Add more detail to the requirement, or choose other kinds of tests.</EmptyState></div>}
          {drafts.length > 0 && (
            <div className="panel sticky bottom-3 z-10 flex flex-wrap items-center gap-3 px-5 py-3 shadow-lg">
              <span className="font-semibold">{chosen.length} of {plural(drafts.length, 'test case')} selected</span>
              <button type="button" className="link" onClick={() => { const on = chosen.length < drafts.length; setDrafts((l) => l.map((d) => ({ ...d, selected: on }))); }}>{chosen.length < drafts.length ? 'Select all' : 'Clear all'}</button>
              <Button variant="primary" icon={Save} className="ml-auto" busy={busy} disabled={!chosen.length || !!writing} onClick={save}>Save {plural(chosen.length, 'test case')}</Button>
            </div>
          )}
        </div>
        {blocker.state === 'blocked' && (
          <ConfirmDialog title="Leave without saving?" confirmLabel="Discard test cases" onConfirm={() => blocker.proceed()} onClose={() => blocker.reset()}>
            {writing ? 'The test cases are still being written. They will be lost.' : `${plural(drafts.length, 'test case')} will be lost.`}
          </ConfirmDialog>
        )}
      </>
    );
  }

  return (
    <>
      <PageHeader
        pinned title="Generate test cases" description="Describe a requirement, then check what AI writes before you save it."
        actions={(
          <>
            {drafts.length > 0 && <Button onClick={() => { setError(''); setView('review'); }}>Back to {plural(drafts.length, 'test case')}</Button>}
            <Button variant="primary" icon={Sparkles} disabled={!limit} onClick={start}>Write test cases</Button>
          </>
        )}
      />
      {/* The margin keeps a field with a message, and its label, below the pinned header. */}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_25rem] [&_[aria-invalid=true]]:scroll-mt-46">
        <RequirementField value={requirement} onChange={changeRequirement} fileName={source?.name} onFile={openFile} busy={busy} limit={limit?.text} error={errors.requirement} />
        <div className="panel divide-y divide-line self-start">
          <Part title="Where do they belong?">
            <div className="grid gap-x-3 gap-y-3.5 sm:grid-cols-2">
              <SelectField label="Project" required value={target.projectId} onChange={(projectId) => change({ projectId, suiteId: '' })} options={accessible.map((p) => ({ value: p.id, label: p.name }))} />
              <SelectField label="Module" required value={target.module} placeholder="Choose a module" options={modules} error={errors.module} onChange={(module) => change({ module })} />
              <SelectField label="Test suite" value={target.suiteId} placeholder="No suite" options={projectSuites.map((s) => ({ value: s.id, label: s.name }))} onChange={(suiteId) => change({ suiteId, module: target.module || projectSuites.find((s) => s.id === suiteId)?.module || '' })} />
              <TextField label="Enhancement" title="Test cases with the same enhancement are tracked together." value={target.enhancement} placeholder="None" options={enhancementNames(inProject)} onChange={(enhancement) => change({ enhancement })} />
            </div>
          </Part>
          <Part title="What kind of tests?">
            <div role="group" aria-label="Kinds of tests" tabIndex={-1} aria-invalid={!!errors.kinds} aria-describedby={errors.kinds ? 'kinds-error' : undefined} className="flex flex-wrap gap-2 outline-none">
              {Object.entries(KINDS).map(([id, { label, hint }]) => {
                const on = kinds.includes(id);
                return <button key={id} type="button" aria-pressed={on} title={hint} onClick={() => setKinds((k) => (on ? k.filter((x) => x !== id) : [...k, id]))} className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-3 font-semibold transition-colors ${on ? '!border-brand bg-tint text-tint-ink' : '!border-line-strong text-muted hover:text-ink'}`}>{on && <Check size={14} strokeWidth={3} aria-hidden />}{label}</button>;
              })}
            </div>
            {errors.kinds && <p id="kinds-error" className="mt-1.5 text-fail">{errors.kinds}</p>}
            <div className="mt-3.5 flex items-center justify-between gap-3">
              <label htmlFor="generate-count" className="font-semibold">At most</label>
              <Select id="generate-count" className="!w-40" value={String(Math.min(Number(count), limit?.count || 25))} onChange={setCount} options={[3, 5, 10, 15, 20, 25].filter((n) => n <= (limit?.count || 25)).map((n) => ({ value: String(n), label: plural(n, 'test case') }))} />
            </div>
          </Part>
          <Part title="Who writes them?"><ServiceChoice status={status} value={provider} onChange={setProvider} consent={consent} onConsent={setConsent} onRetry={check} error={errors.consent} /></Part>
        </div>
      </div>
      {replacement && <ConfirmDialog title="Replace the text?" confirmLabel="Replace text" onConfirm={() => applyFile(replacement)} onClose={() => setReplacement(null)}>The text in the field will be replaced by the text of {replacement.name}.</ConfirmDialog>}
      {blocker.state === 'blocked' && (
        <ConfirmDialog title="Leave without saving?" confirmLabel="Discard test cases" onConfirm={() => blocker.proceed()} onClose={() => blocker.reset()}>{plural(drafts.length, 'test case')} will be lost.</ConfirmDialog>
      )}
    </>
  );
}

export default function GenerateCases() {
  const { accessible } = useScope();
  const can = useCan();
  if (!can('cases.edit')) return <EmptyState icon={Sparkles} title="Your role cannot create test cases" action={<Button to="/cases">See all test cases</Button>}>Ask an admin if you need access.</EmptyState>;
  if (!accessible.length) return <><PageHeader title="Generate test cases" /><div className="panel"><NeedsProject canCreate={can('projects.manage')} /></div></>;
  return <Generator />;
}
