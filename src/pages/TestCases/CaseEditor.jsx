import { useState } from 'react';
import { CircleAlert, FileX } from 'lucide-react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Attachments } from '../../components/common/Attachments';
import { Button } from '../../components/common/Button';
import { EmptyState } from '../../components/common/Feedback';
import { SelectField, TextArea, TextField } from '../../components/common/Fields';
import { ConfirmDialog } from '../../components/common/Overlay';
import { PageHeader } from '../../components/common/Page';
import { copySteps, newStep, StepsEditor, validSteps } from '../../components/testcases/StepsEditor';
import { useData } from '../../context/dataStore';
import { useAction, useCan, useForm, useMembers, useModules, useScope, useUnsavedGuard } from '../../hooks/useApp';
import { saveCase } from '../../services/testCases';
import { AUTOMATION_STATES, CASE_STATUSES, IMPORTANCE, PRIORITIES, TEST_TYPES } from '../../utils/constants';
import { enhancementNames } from '../../utils/enhancements';
import { choose, required } from '../../utils/validate';

const SCHEMA = { name: required('a test case name'), projectId: choose('a project'), module: choose('a module'), scenario: required('the test scenario'), steps: validSteps };
// Imported test cases may have no scenario. They can still be edited without writing one.
const { scenario: _scenario, ...SCHEMA_WITHOUT_SCENARIO } = SCHEMA;
const FIELDS = ['name', 'projectId', 'suiteId', 'module', 'subModule', 'enhancement', 'scenario', 'importance', 'priority', 'type', 'description', 'preconditions', 'testData', 'steps', 'automation', 'automationRef', 'status', 'environment', 'assignedTo', 'attachments'];

// fields: the ones that can fail validation, so the list can point at them.
const SECTIONS = [
  { id: 'basics', title: 'Basic information', fields: ['name', 'projectId', 'module'] },
  { id: 'description', title: 'Test description', fields: ['scenario'] },
  { id: 'setup', title: 'Preconditions and test data', hint: 'What must be true before step 1, and the accounts, values and files the tester needs.' },
  { id: 'steps', title: 'Steps and results', hint: 'Each step has its own expected and actual result.', fields: ['steps'] },
  { id: 'custom', title: 'Additional fields', hint: 'Fields that came with an import.' },
  { id: 'execution', title: 'Execution information', hint: 'Running the test in a cycle updates the status for you.' },
  { id: 'automation', title: 'Automation', hint: 'Whether a script runs this test, and which one.' },
  { id: 'attachments', title: 'Attachments', hint: 'Screenshots, logs or documents.' },
];

function Section({ id, children }) {
  const { title, hint } = SECTIONS.find((s) => s.id === id);
  return (
    <section id={`section-${id}`} aria-labelledby={`title-${id}`} className="panel scroll-mt-20 p-5 sm:p-6">
      <h2 id={`title-${id}`} className="text-base font-bold">{title}</h2>{hint && <p className="text-muted">{hint}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function SectionList({ sections, errors }) {
  return (
    <nav aria-label="Form sections" className="panel sticky top-20 p-2 max-lg:hidden">
      <ul className="space-y-0.5">
        {sections.map(({ id, title, fields = [] }) => (
          <li key={id}>
            <button type="button" onClick={() => document.getElementById(`section-${id}`).scrollIntoView({ block: 'start' })} className="flex w-full items-center justify-between gap-2 rounded-lg px-3 py-1.5 text-left font-medium hover:bg-ink/5">
              {title}{fields.some((f) => errors[f]) && <CircleAlert size={16} className="shrink-0 text-fail" role="img" aria-label="Needs attention" />}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function Editor({ record, initial }) {
  const navigate = useNavigate();
  const { accessible, cases } = useScope({ allProjects: true });
  const suites = useData((s) => s.suites);
  const templates = useData((s) => s.templates);
  const moduleMap = useModules();
  const needsScenario = !record || !!record.scenario;
  const { values, setValues, set, bind, errors, check } = useForm(initial, needsScenario ? SCHEMA : SCHEMA_WITHOUT_SCENARIO);
  const [run, busy] = useAction();
  const [blocker, allowLeave] = useUnsavedGuard(JSON.stringify(values) !== JSON.stringify(initial));

  const members = useMembers(values.projectId, record?.assignedTo);
  const environments = accessible.find((p) => p.id === values.projectId)?.environments.map((e) => e.name) || [];
  const modules = Object.keys(moduleMap);
  // Keep showing values that were removed from settings or from the project since.
  if (values.module && !modules.includes(values.module)) modules.push(values.module);
  if (values.environment && !environments.includes(values.environment)) environments.push(values.environment);

  const changeProject = (projectId) => setValues((v) => ({ ...v, projectId, suiteId: '', assignedTo: '', environment: accessible.find((p) => p.id === projectId)?.environments[0]?.name || '' }));
  const changeSuite = (suiteId) => setValues((v) => ({ ...v, suiteId, module: v.module || suites.find((s) => s.id === suiteId)?.module || '' }));
  const applyTemplate = (id) => {
    const t = templates.find((x) => x.id === id);
    if (t) setValues((v) => ({ ...v, ...t.data, steps: [...v.steps.filter((s) => s.action || s.expected), ...copySteps(t.data.steps)] }));
  };
  const submit = async (e) => {
    e.preventDefault();
    if (!check()) return;
    const data = { ...values, name: values.name.trim(), enhancement: values.enhancement.trim(), suiteId: values.suiteId || null, assignedTo: values.assignedTo || null };
    const result = await run(() => saveCase(record?.id, data), (c) => (record ? `${c.id} saved` : `${c.id} created`));
    if (result) { allowLeave(); navigate(`/cases/${result.id}`, { replace: !!record }); }
  };

  return (
    <form onSubmit={submit} noValidate>
      <PageHeader
        back={record ? { to: `/cases/${record.id}`, label: record.id } : { to: '/cases', label: 'test cases' }}
        title={record ? `Edit ${record.id}` : 'Create test case'} description={record ? undefined : 'The test case ID is generated when you save.'}
      />
      <div className="grid items-start gap-5 lg:grid-cols-[13.5rem_minmax(0,1fr)]">
        <SectionList sections={SECTIONS.filter((s) => s.id !== 'custom' || values.customFields)} errors={errors} />
        <div className="min-w-0 space-y-5">
        <Section id="basics">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {!record && templates.length > 0 && (
              <SelectField
                className="sm:col-span-2 lg:col-span-3" label="Start from a template" value="" placeholder="Choose a template to fill in the form"
                options={templates.map((t) => ({ value: t.id, label: t.name }))} onChange={applyTemplate}
              />
            )}
            <TextField className="sm:col-span-2 lg:col-span-3" label="Test case name" required autoFocus={!record} {...bind('name')} />
            <TextField className="sm:col-span-2 lg:col-span-3" label="Enhancement" hint="The enhancement this test case belongs to. Test cases with the same name here are tracked together." options={enhancementNames(cases.filter((c) => c.projectId === values.projectId))} {...bind('enhancement')} />
            <SelectField label="Project" required disabled={!!record} options={accessible.map((p) => ({ value: p.id, label: p.name }))} placeholder="Choose a project" {...bind('projectId')} onChange={changeProject} />
            <SelectField label="Test suite" options={suites.filter((s) => s.projectId === values.projectId).map((s) => ({ value: s.id, label: s.name }))} placeholder="No suite" {...bind('suiteId')} onChange={changeSuite} />
            <SelectField label="Test type" options={TEST_TYPES} {...bind('type')} />
            <SelectField label="Module" required options={modules} placeholder="Choose a module" {...bind('module')} onChange={(module) => setValues((v) => ({ ...v, module, subModule: '' }))} />
            <TextField label="Sub module" options={moduleMap[values.module] || []} {...bind('subModule')} />
            <div className="grid grid-cols-2 gap-3">
              <SelectField label="Importance" options={IMPORTANCE} {...bind('importance')} />
              <SelectField label="Priority" options={PRIORITIES} {...bind('priority')} />
            </div>
          </div>
        </Section>
        <Section id="description">
          <div className="grid gap-4">
            <TextField label="Test scenario" required={needsScenario} hint="The situation this test covers, in one line." {...bind('scenario')} />
            <TextArea label="Description" {...bind('description')} />
          </div>
        </Section>
        <Section id="setup"><div className="grid gap-4 md:grid-cols-2"><TextArea label="Preconditions" {...bind('preconditions')} /><TextArea label="Test data" {...bind('testData')} /></div></Section>
        <Section id="steps"><StepsEditor value={values.steps} onChange={(v) => set('steps', v)} error={errors.steps} /></Section>
        {values.customFields && (
          <Section id="custom">
            <div className="grid gap-4 md:grid-cols-2">
              {Object.entries(values.customFields).map(([name, text]) => <TextArea key={name} label={name} rows={2} value={text} onChange={(v) => set('customFields', { ...values.customFields, [name]: v })} />)}
            </div>
          </Section>
        )}
        <Section id="execution">
          <div className="grid gap-4 sm:grid-cols-3">
            <SelectField label="Status" options={CASE_STATUSES} {...bind('status')} />
            <SelectField label="Environment" options={environments} placeholder="Not set" {...bind('environment')} />
            <SelectField label="Assigned to" options={members} placeholder="Unassigned" {...bind('assignedTo')} />
          </div>
        </Section>
        <Section id="automation">
          <div className="grid gap-4 sm:grid-cols-3">
            <SelectField label="Automation" options={AUTOMATION_STATES} placeholder="Not decided" {...bind('automation')} />
            <TextField className="sm:col-span-2" label="Name of the automated test" hint="Results imported from your test tool find this test case by this name, or by its ID in the name of the test." {...bind('automationRef')} />
          </div>
        </Section>
        <Section id="attachments"><Attachments value={values.attachments} onChange={(v) => set('attachments', v)} /></Section>
        </div>
      </div>
      <div className="sticky bottom-0 z-10 -mx-4 mt-5 -mb-6 flex items-center justify-end gap-2 border-t bg-surface px-4 py-3 sm:-mx-6 sm:px-6 lg:-mx-8 lg:-mb-7 lg:px-8">
        {Object.keys(errors).length > 0 && <p className="mr-auto text-fail" role="alert">Fix the highlighted fields to save.</p>}
        <Button onClick={() => navigate(record ? `/cases/${record.id}` : '/cases')}>Cancel</Button>
        <Button variant="primary" type="submit" busy={busy}>{record ? 'Save changes' : 'Create test case'}</Button>
      </div>
      {blocker.state === 'blocked' && (
        <ConfirmDialog title="Leave without saving?" confirmLabel="Discard changes" onConfirm={() => blocker.proceed()} onClose={() => blocker.reset()}>
          Your changes to this test case will be lost.
        </ConfirmDialog>
      )}
    </form>
  );
}

export default function CaseEditor() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const { cases, accessible } = useScope({ allProjects: true });
  const { projectId: current } = useScope();
  const suites = useData((s) => s.suites);
  const templates = useData((s) => s.templates);
  const can = useCan();
  const record = id && cases.find((c) => c.id === id);
  // Built once: a background refresh must not reset what the person is typing.
  const [initial] = useState(() => {
    if (id) return record && { ...Object.fromEntries(FIELDS.map((f) => [f, record[f] ?? ''])), ...(Object.keys(record.customFields || {}).length ? { customFields: record.customFields } : {}) };
    const suite = suites.find((s) => s.id === params.get('suite'));
    const template = templates.find((t) => t.id === params.get('template'));
    const projectId = suite?.projectId || current || (accessible.length === 1 ? accessible[0].id : '');
    return {
      name: '', projectId, suiteId: suite?.id || '', module: suite?.module || '', subModule: '', enhancement: params.get('enhancement') || '', scenario: '', importance: 'Medium', priority: 'P2', type: 'Functional',
      description: '', preconditions: '', testData: '', automation: '', automationRef: '', status: 'Not Executed', environment: accessible.find((p) => p.id === projectId)?.environments[0]?.name || '', assignedTo: '', attachments: [],
      ...(template?.data || {}), steps: template ? copySteps(template.data.steps) : [newStep()],
    };
  });
  const back = <Button to="/cases">See all test cases</Button>;
  if (!can('cases.edit')) return <EmptyState icon={FileX} title="Your role cannot edit test cases" action={back}>Ask an admin if you need access.</EmptyState>;
  if (!initial || (id && !record)) return <EmptyState icon={FileX} title={`${id} was not found`} action={back}>It may have been deleted.</EmptyState>;
  return <Editor record={record} initial={initial} />;
}
