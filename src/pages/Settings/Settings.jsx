import { useMemo, useRef, useState } from 'react';
import { Download, Monitor, Moon, Pencil, Plus, ScrollText, Sun, Trash2, Upload } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { Button } from '../../components/common/Button';
import { DataTable } from '../../components/common/DataTable';
import { ExportMenu } from '../../components/common/ExportMenu';
import { EmptyState } from '../../components/common/Feedback';
import { Select, TextArea, TextField } from '../../components/common/Fields';
import { ConfirmDialog, FormModal } from '../../components/common/Overlay';
import { Menu, PageHeader, Panel, SEARCH, SearchInput, Tabs, Toolbar } from '../../components/common/Page';
import { AccountSecurity } from '../../components/users/AccountSecurity';
import { resetData, restoreData, useData } from '../../context/dataStore';
import { SIGN_IN } from '../../context/sessionStore';
import { useUi } from '../../context/uiStore';
import { useAction, useCan, useCurrentUser, useLookup, useModules } from '../../hooks/useApp';
import { downloadBackup, readBackup } from '../../services/backup';
import { exportTable } from '../../services/importExport';
import { saveModules } from '../../services/settings';
import { seesAllProjects } from '../../utils/access';
import { dayKey, formatDateTime, plural } from '../../utils/format';

function Appearance() {
  const { theme, setTheme } = useUi();
  const me = useCurrentUser();
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Panel title="Theme">
        <div role="radiogroup" aria-label="Theme" className="grid grid-cols-3 gap-2">
          {[['light', 'Light', Sun], ['dark', 'Dark', Moon], ['system', 'Match device', Monitor]].map(([id, label, Icon]) => (
            <button key={id} type="button" role="radio" aria-checked={theme === id} onClick={() => setTheme(id)} className={`flex flex-col items-center gap-2 rounded-lg border p-4 font-semibold ${theme === id ? '!border-brand bg-tint text-tint-ink' : 'hover:bg-sunken'}`}><Icon size={20} aria-hidden />{label}</button>
          ))}
        </div>
      </Panel>
      <Panel title="Your account"><p className="font-semibold">{me.name}</p><p className="text-muted">{me.email}</p><p className="mt-2">Role: {me.role}</p><p className="mt-2 text-muted">People who can add users change names, emails and roles in User Management.</p></Panel>
      {SIGN_IN && <AccountSecurity />}
    </div>
  );
}

function ModuleForm({ name, onClose }) {
  const modules = useModules();
  const [values, setValues] = useState({ name: name || '', subs: name ? modules[name].join('\n') : '' });
  const [error, setError] = useState('');
  const [run, busy] = useAction();
  const submit = async () => {
    const title = values.name.trim();
    if (!title) { setError('Enter a module name'); return; }
    if (!name && Object.keys(modules).some((m) => m.toLowerCase() === title.toLowerCase())) { setError('This module already exists'); return; }
    const subs = [...new Set(values.subs.split('\n').map((s) => s.trim()).filter(Boolean))];
    if (await run(() => saveModules({ ...modules, [title]: subs }, title), `${title} saved`)) onClose();
  };
  return (
    <FormModal title={name ? `Edit ${name}` : 'Add module'} submitLabel={name ? 'Save changes' : 'Add module'} busy={busy} onClose={onClose} onSubmit={submit}>
      <div className="grid gap-4">
        <TextField label="Module name" required disabled={!!name} value={values.name} error={error} onChange={(v) => { setError(''); setValues((s) => ({ ...s, name: v })); }} hint={name ? 'The name is used by existing test cases, so it cannot be changed.' : undefined} />
        <TextArea label="Sub modules" rows={6} value={values.subs} onChange={(v) => setValues((s) => ({ ...s, subs: v }))} hint="One per line. They are suggested when writing a test case." />
      </div>
    </FormModal>
  );
}

function Modules() {
  const modules = useModules();
  const cases = useData((s) => s.testCases);
  const suites = useData((s) => s.suites);
  const manage = useCan()('settings.manage');
  const [editing, setEditing] = useState(null);
  const [run] = useAction();
  const remove = (name) => { const { [name]: _gone, ...rest } = modules; run(() => saveModules(rest, `Removed ${name}`), `${name} removed`); };
  return (
    <Panel title="Modules" description="Used by test suites, test cases and defects." actions={manage && <Button icon={Plus} onClick={() => setEditing('')}>Add module</Button>} flush>
      <ul className="divide-y divide-line border-t">
        {Object.entries(modules).map(([name, subs]) => {
          const used = cases.filter((c) => c.module === name).length + suites.filter((s) => s.module === name).length;
          return (
            <li key={name} className="flex items-center gap-3 px-5 py-3.5">
              <div className="min-w-0 flex-1"><p className="font-semibold">{name}</p><p className="text-muted">{subs.join(', ') || 'No sub modules'}</p></div>
              <span className="text-muted max-sm:hidden">{plural(cases.filter((c) => c.module === name).length, 'test case')}</span>
              <Menu label={`Actions for ${name}`} items={[
                { label: 'Edit', icon: Pencil, hidden: !manage, onClick: () => setEditing(name) },
                { label: used ? 'In use, cannot remove' : 'Remove', icon: Trash2, danger: !used, disabled: used > 0, hidden: !manage, onClick: () => remove(name) },
              ]} />
            </li>
          );
        })}
      </ul>
      {editing !== null && <ModuleForm name={editing} onClose={() => setEditing(null)} />}
    </Panel>
  );
}

const ENTITY = { testCase: 'Test case', suite: 'Test suite', project: 'Project', cycle: 'Test cycle', defect: 'Defect', user: 'User', role: 'Role', settings: 'Settings', sharedSteps: 'Shared steps', template: 'Template' };

function AuditLog() {
  const activity = useData((s) => s.activity);
  const projects = useData((s) => s.projects);
  const roles = useData((s) => s.roles);
  const me = useCurrentUser();
  const { userName } = useLookup();
  const [q, setQ] = useState('');
  const [entity, setEntity] = useState('');
  const rows = useMemo(() => {
    const all = seesAllProjects(roles, me);
    const mine = new Set(projects.filter((p) => p.memberIds.includes(me.id)).map((p) => p.id));
    return activity.filter((a) => (all || !a.projectId || mine.has(a.projectId)) && (!entity || a.entity === entity)
      && `${userName(a.userId)} ${a.action} ${a.entityId} ${a.label} ${a.detail}`.toLowerCase().includes(q.toLowerCase()));
  }, [activity, projects, roles, me, entity, q, userName]);
  const columns = [
    { key: 'at', label: 'When', className: 'whitespace-nowrap', render: (a) => formatDateTime(a.at) },
    { key: 'user', label: 'Who', className: 'whitespace-nowrap', sort: (a) => userName(a.userId), render: (a) => userName(a.userId) },
    { key: 'action', label: 'Action' },
    { key: 'entity', label: 'Type', className: 'whitespace-nowrap', render: (a) => ENTITY[a.entity] || a.entity },
    { key: 'label', label: 'Item', className: 'min-w-56', render: (a) => <>{a.label}<span className="block text-muted">{a.entityId}</span></> },
    { key: 'detail', label: 'Details', className: 'min-w-40' },
  ];
  const doExport = (format) => exportTable({
    format, filename: `audit-log-${dayKey()}`, title: 'Audit log', columns: [['when', 'When'], ['who', 'Who'], ['action', 'Action'], ['type', 'Type'], ['entityId', 'ID'], ['label', 'Item'], ['detail', 'Details']].map(([key, label]) => ({ key, label })),
    rows: rows.map((a) => ({ ...a, when: a.at, who: userName(a.userId), type: ENTITY[a.entity] || a.entity })),
  });
  return (
    <div className="panel overflow-hidden">
      <Toolbar>
        <SearchInput value={q} onChange={setQ} placeholder="Search the audit log" className={SEARCH} />
        <Select aria-label="Type" className="!w-auto" value={entity} onChange={setEntity} options={Object.entries(ENTITY).map(([value, label]) => ({ value, label }))} placeholder="Any type" />
        <span className="ml-auto" /><ExportMenu onExport={doExport} disabled={!rows.length} />
      </Toolbar>
      <DataTable caption="Audit log" rows={rows} columns={columns} pageSize={25} initialSort={{ key: 'at', desc: true }} empty={<EmptyState icon={ScrollText} title="No matching entries">Every change made in the app is recorded here.</EmptyState>} />
    </div>
  );
}

const COUNTED = [['projects', 'Projects'], ['suites', 'Test suites'], ['testCases', 'Test cases'], ['cycles', 'Test cycles'], ['runs', 'Tests in cycles'], ['defects', 'Defects'], ['users', 'Users']];

/** backup: { name, data }. Shows what will change, because everything is replaced. */
function RestoreDialog({ backup, onClose }) {
  const now = useData();
  const [run, busy] = useAction();
  const restore = async () => {
    const done = await run(async () => { await downloadBackup('testdeck-before-restore'); await restoreData(backup.data); }, 'Backup restored');
    if (done) onClose();
  };
  return (
    <ConfirmDialog title="Restore this backup?" confirmLabel="Replace all data" busy={busy} onClose={onClose} onConfirm={restore}>
      <p className="break-words">Everything in TestDeck is replaced with the content of <strong>{backup.name}</strong>. Anything added or changed since that backup is lost.</p>
      <table className="my-4 w-full">
        <thead><tr className="border-b text-muted"><th className="py-1.5 text-left font-semibold">Records</th><th className="py-1.5 text-right font-semibold">Now</th><th className="py-1.5 text-right font-semibold">In the backup</th></tr></thead>
        <tbody>{COUNTED.map(([key, label]) => <tr key={key} className="border-b last:border-0"><td className="py-1.5">{label}</td><td className="text-right tabular-nums">{now[key].length}</td><td className="text-right font-semibold tabular-nums">{backup.data[key].length}</td></tr>)}</tbody>
      </table>
      {SIGN_IN && <p className="mb-2 text-muted">People keep their password if their email address is in the backup. Your own account always stays.</p>}
      <p className="text-muted">A copy of the current data is downloaded first, so you can go back.</p>
    </ConfirmDialog>
  );
}

function DataPanel() {
  const file = useRef(null);
  const [restoring, setRestoring] = useState(null);
  const [reading, busyReading] = useAction();
  const mayManage = useCan()('settings.manage');
  const me = useCurrentUser();
  const manage = SIGN_IN ? me.role === 'Admin' : mayManage; // on the server this concerns the data of everyone
  const [confirming, setConfirming] = useState(false);
  const [run, busy] = useAction();
  const [saving, busySaving] = useAction();
  const backup = () => saving(downloadBackup, 'Backup downloaded');
  const choose = async (e) => {
    const [chosen] = e.target.files;
    e.target.value = ''; // the same file can be chosen again
    if (!chosen) return;
    const data = await reading(() => readBackup(chosen));
    if (data) setRestoring({ name: chosen.name, data });
  };
  return (
    <div className="space-y-5">
      <Panel title="Where your data is stored">
        <p className="max-w-2xl">{SIGN_IN ? 'Data is stored in the database of the TestDeck server and shared by everyone who signs in.' : 'Data is stored in this browser only. Other people and other browsers do not see it, and clearing site data removes it. To use sign-in and the shared database, start TestDeck with npm start.'}</p>
      </Panel>
      {manage && (
        <Panel title="Backup, restore and delete">
          <div className="flex flex-wrap gap-2"><Button icon={Download} busy={busySaving} onClick={() => backup()}>Download backup</Button><Button icon={Upload} busy={busyReading} onClick={() => file.current.click()}>Restore backup</Button><input ref={file} type="file" accept=".json,application/json" className="hidden" aria-label="Backup file" onChange={choose} /><Button icon={Trash2} onClick={() => setConfirming(true)}>Delete all data</Button></div>
          <p className="mt-2 text-muted">The backup is a JSON file with every record, including attachments. Restoring one replaces all data, after you confirm.</p>
        </Panel>
      )}
      {restoring && <RestoreDialog backup={restoring} onClose={() => setRestoring(null)} />}
      {confirming && <ConfirmDialog title="Delete all data?" confirmLabel="Delete all data" busy={busy} onClose={() => setConfirming(false)} onConfirm={async () => { if (await run(resetData, 'All data deleted')) setConfirming(false); }}>Every project, test case, result, defect and user is deleted. {SIGN_IN ? 'Only your own account stays.' : 'One admin account is created.'} It cannot be undone. Download a backup first if you may need the data.</ConfirmDialog>}
    </div>
  );
}

export default function Settings() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') || 'appearance';
  return (
    <>
      <PageHeader title="Settings" description="Appearance, modules, the audit log and your data." />
      <Tabs className="mb-5" value={tab} onChange={(t) => setParams({ tab: t })} tabs={[{ id: 'appearance', label: 'Appearance and account' }, { id: 'modules', label: 'Modules' }, { id: 'audit', label: 'Audit log' }, { id: 'data', label: 'Data' }]} />
      {tab === 'appearance' && <Appearance />}
      {tab === 'modules' && <Modules />}
      {tab === 'audit' && <AuditLog />}
      {tab === 'data' && <DataPanel />}
    </>
  );
}
