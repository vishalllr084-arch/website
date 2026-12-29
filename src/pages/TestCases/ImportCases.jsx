import { useEffect, useMemo, useRef, useState } from 'react';
import { FileX } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Button } from '../../components/common/Button';
import { EmptyState, NeedsProject } from '../../components/common/Feedback';
import { ConfirmDialog } from '../../components/common/Overlay';
import { PageHeader } from '../../components/common/Page';
import { MappingStep } from '../../components/import/MappingStep';
import { Notice, WizardSteps } from '../../components/import/parts';
import { ConfirmStep, ImportResult, PreviewStep, ValidateStep } from '../../components/import/ReviewSteps';
import { Destination, UploadStep } from '../../components/import/UploadStep';
import { useData } from '../../context/dataStore';
import { toast } from '../../context/uiStore';
import { useCan, useLookup, useModules, useScope, useUnsavedGuard } from '../../hooks/useApp';
import { aiAvailable, formatWithAi } from '../../services/import/aiFormat';
import { checkDrafts, countRecords } from '../../services/import/check';
import { commitImport, recordFailedImport } from '../../services/import/commit';
import { plain } from '../../services/import/fields';
import { applySaved, autoMap, checkMapping, findHeaderRow, findSaved, getHeaders } from '../../services/import/mapping';
import { buildDrafts } from '../../services/import/normalize';
import { parseFile } from '../../services/import/parseFile';
import { enhancementLink, enhancementNames } from '../../utils/enhancements';
import { plural } from '../../utils/format';

const [UPLOAD, MAPPING, PREVIEW, VALIDATE, CONFIRM, SUMMARY] = [0, 1, 2, 3, 4, 5];
const EMPTY = { book: null, tableIndex: 0, headerRow: 0, mapping: [], applied: '', drafts: [], builtFrom: '' };

/** The import wizard. It only holds what the person sees; reading, mapping, checking and saving are in services/import/. */
function ImportWizard({ enhancement }) {
  const { accessible, projectId: current } = useScope();
  const all = useScope({ allProjects: true });
  const users = useData((s) => s.users);
  const savedMappings = useData((s) => s.importMappings);
  const moduleMap = useModules();
  const lookup = useLookup();
  const can = useCan();
  const navigate = useNavigate();

  const [step, setStep] = useState(UPLOAD);
  const [target, setTarget] = useState(() => ({ projectId: current || accessible[0]?.id || '', suiteId: '', enhancement, module: '', moduleForAll: false, createModules: true }));
  const [rules, setRules] = useState({ duplicates: 'update', onlyValid: true });
  const [file, setFile] = useState(null);
  const [fileError, setFileError] = useState('');
  const [progress, setProgress] = useState(null);
  const [data, setData] = useState(EMPTY); // the file, its mapping and the drafts made from it
  const [showErrors, setShowErrors] = useState(false);
  const [smart, setSmart] = useState(true);
  const [ai, setAi] = useState(false);
  const [aiReady, setAiReady] = useState(null); // null while checking
  const [aiProgress, setAiProgress] = useState(null);
  const [filter, setFilter] = useState('all');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [entry, setEntry] = useState(null);
  const [blocker] = useUnsavedGuard(!!file && step < SUMMARY);
  const request = useRef(null);
  const open = useRef(true);

  useEffect(() => {
    open.current = true;
    aiAvailable().then((ready) => { if (open.current) setAiReady(ready); });
    return () => { open.current = false; request.current?.abort(); };
  }, []);
  useEffect(() => { window.scrollTo(0, 0); }, [step]);
  // The project filter in the sidebar can still be changed here. Follow it until the file is read.
  useEffect(() => { if (current && step === UPLOAD) setTarget((t) => (t.projectId === current ? t : { ...t, projectId: current, suiteId: '' })); }, [current]); // eslint-disable-line react-hooks/exhaustive-deps
  // Saving cannot be stopped halfway, so a click elsewhere is ignored until it is done.
  useEffect(() => { if (saving && blocker.state === 'blocked') blocker.reset(); }, [saving, blocker]);

  const changeTarget = (patch) => setTarget((t) => ({ ...t, ...patch }));
  const { projectId } = target;
  const project = accessible.find((p) => p.id === projectId);
  const context = useMemo(() => ({
    cases: all.cases.filter((c) => c.projectId === projectId), suites: all.suites.filter((s) => s.projectId === projectId),
    users: users.filter((u) => u.status === 'Active' && project?.memberIds.includes(u.id)), modules: Object.keys(moduleMap), canCreateModules: can('settings.manage'),
  }), [all, projectId, project, users, moduleMap, can]);
  const { book, tableIndex, headerRow, mapping, applied, drafts, builtFrom } = data;
  // After the import the project has changed, so checking again would compare the records with themselves.
  const records = useMemo(() => (step >= PREVIEW && step < SUMMARY ? checkDrafts(drafts, context, target, rules) : []), [step, drafts, context, target, rules]);
  const counts = countRecords(records);
  const ready = counts.create + counts.update;
  const known = new Set(context.modules.map(plain));
  const unknownModules = [...new Map(drafts.filter((d) => !d.removed && d.values.module && !known.has(plain(d.values.module))).map((d) => [plain(d.values.module), d.values.module])).values()];
  const newModules = [...new Set(records.filter((r) => ['create', 'update'].includes(r.outcome) && r.data.module && !context.modules.includes(r.data.module)).map((r) => r.data.module))];
  const problems = checkMapping(mapping);
  const edited = drafts.some((d) => d.edited || d.removed || d.checked);

  /* ---------- Reading and mapping ---------- */

  const customNames = useMemo(() => [...new Set(context.cases.flatMap((c) => Object.keys(c.customFields || {})))], [context.cases]);
  const layout = (nextBook, index, row = findHeaderRow(nextBook.tables[index]), saved) => {
    const table = nextBook.tables[index];
    const headers = getHeaders(table, row);
    let next = autoMap(headers, table, row, customNames);
    const match = saved === undefined ? findSaved(savedMappings, headers) : saved;
    if (match) next = applySaved(match, next);
    return { book: nextBook, tableIndex: index, headerRow: row, mapping: next, applied: match?.id || '' };
  };
  const relayout = (index, row, saved) => setData((d) => ({ ...d, ...layout(book, index, row, saved) }));

  const pickFile = (next) => { setFile(next); setFileError(''); setData(EMPTY); setShowErrors(false); setFilter('all'); };
  const upload = async () => {
    if (!file) { setFileError('Choose a file first.'); return; }
    if (!project) { setFileError('Choose the project to import into.'); return; }
    if (book) { setStep(MAPPING); return; }
    setFileError('');
    try {
      const next = await parseFile(file, (value, label) => { if (open.current) setProgress({ value, label }); });
      if (!open.current) return;
      // Start with the sheet that looks most like test cases.
      const scores = next.tables.map((_, i) => layout(next, i, undefined, null).mapping.filter((m) => m.match === 'exact').length);
      setData({ ...EMPTY, ...layout(next, scores.indexOf(Math.max(...scores))) });
      setStep(MAPPING);
    } catch (e) { if (open.current) setFileError(e.message); } finally { if (open.current) setProgress(null); }
  };

  const preview = async () => {
    setShowErrors(true);
    if (problems.errors.length) return;
    const useAi = ai && aiReady === true;
    const signature = JSON.stringify([tableIndex, headerRow, mapping.map((m) => [m.target, m.custom]), smart, useAi, projectId]);
    if (signature === builtFrom) { setStep(PREVIEW); return; }
    const knownIds = new Set(context.cases.map((c) => c.id.toLowerCase()));
    let next = buildDrafts(book.tables[tableIndex], headerRow, mapping, { smart, knownIds });
    if (!next.length) { setFileError(''); toast('There are no records below the column names. Check which row holds them.', 'error'); return; }
    if (useAi) {
      request.current = new AbortController();
      const report = (done, total) => { if (open.current) setAiProgress({ value: done / total, label: `AI is formatting ${done} of ${total} records` }); };
      report(0, next.length);
      try {
        const result = await formatWithAi(next, { onProgress: report, signal: request.current.signal });
        next = result.drafts;
        if (result.failed) toast(`AI formatting did not work for ${plural(result.failed, 'record')}. ${result.error} The standard formatting is used instead.`, 'error');
      } catch { return; } finally { if (open.current) setAiProgress(null); }
    }
    if (!open.current) return;
    setData((d) => ({ ...d, drafts: next, builtFrom: signature }));
    setFilter('all');
    setStep(PREVIEW);
  };

  const patchDrafts = (keys, values) => setData((d) => ({ ...d, drafts: d.drafts.map((x) => (keys.includes(x.key) ? { ...x, ...values } : x)) }));

  /* ---------- Saving ---------- */

  const blocked = !rules.onlyValid && counts.failed > 0;
  const save = async () => {
    setSaving(true);
    setSaveError('');
    const job = { projectId, suiteId: target.suiteId, file, records, newModules, rule: rules.duplicates };
    try {
      setEntry(await commitImport(job));
      setStep(SUMMARY);
    } catch (e) {
      setSaveError(`${e.message} No test case was changed.`);
      recordFailedImport({ ...job, message: e.message }).catch(() => {}); // storage itself may be the problem
    } finally { setSaving(false); }
  };

  const restart = () => { pickFile(null); setEntry(null); setSaveError(''); setTarget((t) => ({ ...t, enhancement, createModules: true })); setStep(UPLOAD); };
  const origin = enhancement ? { to: enhancementLink(enhancement), label: enhancement } : { to: '/cases', label: 'test cases' };

  const destination = <Destination target={target} onChange={changeTarget} projects={accessible} suites={context.suites} modules={context.modules} enhancements={enhancementNames(context.cases)} lockProject={step > UPLOAD} />;
  const cancel = <Button disabled={saving} onClick={() => navigate(origin.to)}>Cancel</Button>;
  const back = <><Button className="mr-auto" disabled={saving} onClick={() => { setSaveError(''); setStep(step - 1); }}>Back</Button>{cancel}</>;
  const next = (label, onClick, props) => <Button variant="primary" onClick={onClick} {...props}>{label}</Button>;
  const footer = {
    [UPLOAD]: <>{cancel}{next('Upload and preview', upload, { busy: !!progress, disabled: !file })}</>,
    [MAPPING]: aiProgress ? <Button onClick={() => request.current.abort()}>Cancel AI formatting</Button> : <>{back}{next('Preview test cases', preview)}</>,
    [PREVIEW]: <>{back}{next('Validate records', () => setStep(VALIDATE))}</>,
    [VALIDATE]: <>{back}{next('Review import', () => setStep(CONFIRM), { disabled: blocked || !ready })}</>,
    [CONFIRM]: <>{back}{next(`Import ${plural(ready, 'test case')}`, save, { busy: saving, disabled: !ready || blocked })}</>,
    [SUMMARY]: <><Button className="mr-auto" onClick={restart}>Import another file</Button><Button to="/cases?tab=imports">Import history</Button>{next('View test cases', () => navigate(origin.to))}</>,
  }[step];

  const header = <PageHeader back={origin} showIcon title="Import test cases" description="Add test cases from a spreadsheet, a document or an export of another tool." />;
  if (!accessible.length) return <>{header}<div className="panel"><NeedsProject canCreate={can('projects.manage')} /></div></>;
  return (
    <div className="flex min-h-[calc(100dvh-7rem)] flex-col lg:min-h-[calc(100dvh-7.5rem)]">
      {header}
      <div className="panel mb-5 p-5 sm:p-6">
        <WizardSteps current={step} />
        {step === UPLOAD && <UploadStep file={file} onFile={pickFile} error={fileError} onError={setFileError} progress={progress} destination={destination} />}
        {step === MAPPING && (
          <MappingStep
            {...{ book, tableIndex, headerRow, mapping, applied, problems, smart, ai, aiReady, aiProgress, edited, showErrors }}
            onTable={(i) => relayout(i)} onHeaderRow={(r) => relayout(tableIndex, r)} onReset={() => relayout(tableIndex, headerRow, null)}
            onMapping={(m) => setData((d) => ({ ...d, mapping: m }))} onSmart={setSmart} onAi={setAi}
            onApply={(saved, keep) => (keep ? setData((d) => ({ ...d, applied: saved?.id || '' })) : relayout(tableIndex, headerRow, saved || null))}
          />
        )}
        {step === PREVIEW && <PreviewStep records={records} context={context} newModules={newModules} onChange={patchDrafts} filter={filter} onFilter={setFilter} />}
        {step === VALIDATE && (
          <ValidateStep
            {...{ records, rules, destination, unknownModules, target, blocked }} canCreateModules={context.canCreateModules && !(target.module && target.moduleForAll)}
            onRules={(patch) => setRules((r) => ({ ...r, ...patch }))} onTarget={changeTarget} onShow={(f) => { setFilter(f); setStep(PREVIEW); }}
          />
        )}
        {step === VALIDATE && !ready && !blocked && <div className="mt-6"><Notice level="review">No record can be imported yet. Fix the errors above or change the import settings.</Notice></div>}
        {step === CONFIRM && <ConfirmStep records={records} file={file} projectName={project.name} suiteName={target.suiteId && lookup.suiteName(target.suiteId)} enhancement={target.enhancement.trim()} newModules={newModules} error={saveError} busy={saving} />}
        {step === SUMMARY && (
          <div className="space-y-6">
            <Notice level={entry.counts.failed ? 'review' : 'ok'} role="status">{plural(entry.counts.created + entry.counts.updated, 'test case')} from {entry.fileName} {entry.counts.created + entry.counts.updated === 1 ? 'is' : 'are'} now in {lookup.projectName(entry.projectId)}.</Notice>
            <ImportResult entry={entry} />
          </div>
        )}
      </div>
      <div className="sticky bottom-0 z-10 -mx-4 mt-auto -mb-6 flex flex-wrap items-center justify-end gap-2 border-t bg-surface px-4 py-3 sm:-mx-6 sm:px-6 lg:-mx-8 lg:-mb-7 lg:px-8">{footer}</div>
      {blocker.state === 'blocked' && !saving && <ConfirmDialog title="Stop this import?" confirmLabel="Stop import" onClose={() => blocker.reset()} onConfirm={() => blocker.proceed()}>Nothing has been saved. The file, your mapping and your edits will be discarded.</ConfirmDialog>}
    </div>
  );
}

export default function ImportCases() {
  const [params] = useSearchParams();
  if (!useCan()('cases.edit')) return <EmptyState icon={FileX} title="Your role cannot import test cases" action={<Button to="/cases">See all test cases</Button>}>Ask an admin if you need access.</EmptyState>;
  return <ImportWizard enhancement={params.get('enhancement') || ''} />;
}
