import { useState } from 'react';
import { FileText, RefreshCw, Trash2, UploadCloud } from 'lucide-react';
import { useDropzone } from 'react-dropzone';
import { useAction } from '../../hooks/useApp';
import { checkFile, IMPORT_FORMATS, MAX_IMPORT_MB } from '../../services/import/parseFile';
import { downloadSample, SAMPLE_FORMATS, SAMPLE_LAYOUTS } from '../../services/import/templates';
import { fileSize, plural } from '../../utils/format';
import { Button } from '../common/Button';
import { SelectField, TextField } from '../common/Fields';
import { Block, Check, Notice, Progress } from './parts';

/** Project, suite, module and enhancement the test cases go into. */
export function Destination({ target, onChange, projects, suites, modules, enhancements, lockProject }) {
  return (
    <div className="@container">
      <div className="grid gap-4 @lg:grid-cols-3">
        <SelectField label="Project" required disabled={lockProject} value={target.projectId} onChange={(projectId) => onChange({ projectId, suiteId: '' })} options={projects.map((p) => ({ value: p.id, label: p.name }))} />
        <SelectField label="Test suite" value={target.suiteId} onChange={(suiteId) => onChange({ suiteId, module: target.module || suites.find((s) => s.id === suiteId)?.module || '' })} placeholder="From the file, or none" options={suites.map((s) => ({ value: s.id, label: s.name }))} />
        <SelectField label="Module" value={target.module} onChange={(module) => onChange({ module, moduleForAll: module ? target.moduleForAll : false })} placeholder="From the file" options={modules} />
        <TextField className="@lg:col-span-3" label="Enhancement" value={target.enhancement} onChange={(enhancement) => onChange({ enhancement })} placeholder="From the file, or none" options={enhancements} hint="Tracks every test case in this file together on the Enhancements page. Choose one or type a new name." />
      </div>
      {target.module && (
        <div className="mt-3">
          <Check label={`Use ${target.module} for every test case`} hint={target.moduleForAll ? 'Modules named in the file are not used.' : `${target.module} is used only where the file names no module.`} checked={target.moduleForAll} onChange={(moduleForAll) => onChange({ moduleForAll })} />
        </div>
      )}
    </div>
  );
}

function Samples() {
  const [layout, setLayout] = useState('standard');
  const [run, busy] = useAction();
  const { label, columns, cases, rows, perStep } = SAMPLE_LAYOUTS.find((l) => l.value === layout);
  return (
    <Block title="Sample files" hint="Your file does not have to look like these. Use one if you are starting from nothing.">
      <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
        <SelectField label="Layout" className="w-full sm:w-72" value={layout} onChange={setLayout} options={SAMPLE_LAYOUTS} />
        <div role="group" aria-labelledby="sample-formats">
          <p id="sample-formats" className="mb-1.5 font-semibold">Download as</p>
          <div className="flex flex-wrap gap-2">
            {SAMPLE_FORMATS.map(([format, name]) => <Button key={format} disabled={busy} aria-label={`Download ${name} sample`} onClick={() => run(() => downloadSample(layout, format), 'Sample downloaded')}>{name}</Button>)}
          </div>
        </div>
      </div>
      <p className="mt-4 mb-2 text-muted" role="status">This sample has {plural(cases.length, 'test case')} in {columns.length} columns, with one row for each {perStep ? 'step' : 'test case'}.</p>
      <div key={layout} role="region" aria-label={`Sample: ${label}`} tabIndex={0} className="max-h-96 overflow-auto rounded-xl border">
        <table className="w-full text-left text-[0.8125rem]">
          <thead className="sticky top-0 bg-sunken text-muted"><tr>{columns.map((c) => <th key={c} scope="col" className="px-3 py-2 font-semibold whitespace-nowrap">{c}</th>)}</tr></thead>
          <tbody className="divide-y divide-line">
            {rows.map((r, i) => <tr key={i} className="align-top">{columns.map((c) => <td key={c} className={`px-3 py-2 whitespace-pre-line ${r[c].length > 24 ? 'min-w-56' : ''}`}>{r[c]}</td>)}</tr>)}
          </tbody>
        </table>
      </div>
    </Block>
  );
}

export function UploadStep({ file, onFile, error, onError, progress, destination }) {
  const { getRootProps, getInputProps, isDragActive, open } = useDropzone({
    multiple: false, noClick: true, noKeyboard: true, disabled: !!progress,
    onDrop: (accepted, rejected) => {
      if (rejected.length) { onError('Drop one file at a time.'); return; }
      const problem = checkFile(accepted[0]);
      if (problem) onError(problem); else onFile(accepted[0]);
    },
  });
  return (
    <div className="grid grid-cols-1 gap-x-8 gap-y-7 lg:grid-cols-[minmax(0,1fr)_22rem] lg:grid-rows-[auto_1fr]">
      <Block title="File">
        <div {...getRootProps({ className: `rounded-xl border border-dashed grid min-h-56 place-content-center p-6 text-center transition-colors sm:p-8 ${isDragActive ? '!border-brand bg-brand/8' : '!border-line-strong bg-sunken'}` })}>
          <input {...getInputProps({ 'aria-label': 'Test case file' })} />
          {file ? (
            <div className="mx-auto w-full max-w-lg text-left">
              <div className="flex flex-wrap items-center gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-tint text-tint-ink"><FileText size={20} aria-hidden /></span>
                <div className="min-w-0 flex-1"><p className="font-semibold break-all">{file.name}</p><p className="text-muted">{fileSize(file.size)}</p></div>
                {!progress && <div className="flex gap-2"><Button icon={RefreshCw} onClick={open}>Replace</Button><Button icon={Trash2} onClick={() => onFile(null)}>Remove</Button></div>}
              </div>
              {progress && <div className="mt-4"><Progress {...progress} /></div>}
            </div>
          ) : (
            <>
              <UploadCloud size={32} className="mx-auto text-brand" aria-hidden />
              <p className="mt-2 text-base font-bold">{isDragActive ? 'Drop the file to add it' : 'Drag and drop your file here'}</p>
              <p className="mt-0.5 text-muted">{IMPORT_FORMATS.map((f) => f.toUpperCase()).join(', ')}, up to {MAX_IMPORT_MB} MB</p>
              <Button variant="primary" className="mx-auto mt-4" onClick={open}>Browse files</Button>
            </>
          )}
        </div>
        {error && <div className="mt-3"><Notice level="error" role="alert">{error}</Notice></div>}
      </Block>
      <div className="lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:border-l lg:pl-8"><Block title="Import into">{destination}</Block></div>
      <Samples />
    </div>
  );
}
