import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, FileJson, Loader2, MonitorDown, PackagePlus } from 'lucide-react';
import { AuthForm, AuthShell, newPassword, PASSWORD_HINT, PasswordField, samePassword } from '../../components/auth/AuthShell';
import { Button } from '../../components/common/Button';
import { SelectField, TextField } from '../../components/common/Fields';
import { linkedSetupCode, setUp, useSession } from '../../context/sessionStore';
import { FIRST_ADMIN } from '../../data/seed';
import { useForm } from '../../hooks/useApp';
import { readBrowserData } from '../../services/api/mockAdapter';
import { checkBackup, readBackup } from '../../services/backup';
import { plural } from '../../utils/format';
import { email, required } from '../../utils/validate';

const RULES = { code: required('the setup code'), name: required('your name'), email, password: newPassword, repeat: samePassword };
const contents = (data) => [plural(data.projects.length, 'project'), plural(data.testCases.length, 'test case'), plural(data.runs.length, 'test in cycles', 'tests in cycles'), plural(data.defects.length, 'defect')].join(', ');
const adminsOf = (data) => data.users.filter((u) => u.status === 'Active').sort((a, b) => (b.role === 'Admin') - (a.role === 'Admin'));

function Choice({ icon: Icon, name, checked, onChange, title, children }) {
  return (
    <label className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3.5 ${checked ? '!border-brand bg-tint' : '!border-line-strong hover:bg-sunken'}`}>
      <input type="radio" name={name} checked={checked} onChange={onChange} className="mt-1 accent-[var(--brand)]" />
      <span className="min-w-0 flex-1"><span className="block font-semibold">{title}</span><span className="block break-words text-muted">{children}</span></span>
      <Icon size={18} className="mt-0.5 shrink-0 text-muted" aria-hidden />
    </label>
  );
}

/** First start with the server: create the first admin and decide what data to begin with. */
export function Setup() {
  const [browser, setBrowser] = useState(undefined); // undefined while looking, null when there is none
  const [backup, setBackup] = useState(null); // { name, data }
  const [source, setSource] = useState('empty');
  const [person, setPerson] = useState('');
  const { values, setValues, bind, check } = useForm({ code: linkedSetupCode, name: '', email: '', password: '', repeat: '' }, RULES);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [notes, setNotes] = useState(null);
  const file = useRef(null);

  const data = { browser, backup: backup?.data }[source] || null;
  const people = data ? adminsOf(data) : [];

  /** Fills in who you are in the chosen data. */
  const choosePerson = (from, id) => {
    const user = from?.users.find((u) => u.id === id);
    setPerson(id);
    const placeholder = user?.email === FIRST_ADMIN.email; // the account a new installation starts with
    setValues((v) => ({ ...v, name: user && !placeholder ? user.name : '', email: user && !placeholder ? user.email : '' }));
  };
  const choose = (next, from) => { setError(''); setSource(next); choosePerson(from, from ? adminsOf(from)[0]?.id || '' : ''); };

  useEffect(() => {
    let left = false;
    readBrowserData().then((raw) => (raw && raw.projects.length ? checkBackup(raw) : null)).then((found) => {
      if (left) return;
      setBrowser(found);
      if (found) choose('browser', found);
    }).catch((e) => { if (!left) { setBrowser(null); setError(`The data in this browser cannot be read. ${e.message}`); } });
    return () => { left = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the page opens
  }, []);

  const pickFile = async (e) => {
    const [chosen] = e.target.files;
    e.target.value = '';
    if (!chosen) return;
    try {
      const read = await readBackup(chosen);
      setBackup({ name: chosen.name, data: read });
      choose('backup', read);
    } catch (x) { setError(x.message); }
  };

  const submit = async () => {
    setError('');
    if (!check()) return;
    setBusy(true);
    try {
      const done = await setUp(values.code, { name: values.name.trim(), email: values.email.trim(), password: values.password, userId: person || null, data });
      if (done.notes.length) setNotes(done.notes);
      else await useSession.getState().check();
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  };

  if (notes) {
    return (
      <AuthShell wide title="TestDeck is ready" description="Your data was moved. A few records needed attention:">
        <ul className="mb-6 list-disc space-y-1.5 pl-5">{notes.map((n) => <li key={n}>{n}</li>)}</ul>
        <Button variant="primary" icon={CheckCircle2} onClick={() => useSession.getState().check()}>Open TestDeck</Button>
      </AuthShell>
    );
  }
  return (
    <AuthShell wide title="Set up TestDeck" description="This is the first start with the shared database. Create your account, and choose what to begin with.">
      <AuthForm onSubmit={submit} error={error}>
        <div className="grid gap-6">
          <fieldset className="grid min-w-0 gap-2">
            <legend className="mb-2 font-semibold">Begin with</legend>
            {browser === undefined && <p className="flex items-center gap-2 text-muted"><Loader2 size={16} className="animate-spin" aria-hidden />Looking for data in this browser</p>}
            {browser && <Choice icon={MonitorDown} name="source" checked={source === 'browser'} onChange={() => choose('browser', browser)} title="The data in this browser">{contents(browser)}. It is copied, so the original stays in the browser.</Choice>}
            <Choice icon={FileJson} name="source" checked={source === 'backup'} onChange={() => { if (backup) choose('backup', backup.data); else file.current.click(); }} title="A backup file">
              {backup ? `${backup.name}: ${contents(backup.data)}.` : 'A file saved with Settings, Data, Download backup.'}
              {backup && <> <button type="button" className="link" onClick={() => file.current.click()}>Choose another file</button></>}
            </Choice>
            <Choice icon={PackagePlus} name="source" checked={source === 'empty'} onChange={() => choose('empty', null)} title="Nothing">Start with an empty TestDeck.</Choice>
            <input ref={file} type="file" accept=".json,application/json" className="hidden" aria-label="Backup file" onChange={pickFile} />
          </fieldset>

          <fieldset className="grid min-w-0 gap-4 sm:grid-cols-2">
            <legend className="mb-3 font-semibold">Your account</legend>
            {data && (
              <SelectField
                className="sm:col-span-2" label="Who are you in this data?" value={person} onChange={(id) => choosePerson(data, id)} placeholder="Nobody yet, add me"
                options={people.map((u) => ({ value: u.id, label: `${u.name}, ${u.role}` }))} hint="Everything this person did stays with your account. You become an admin."
              />
            )}
            <TextField label="Your name" required autoComplete="name" {...bind('name')} />
            <TextField label="Email" type="email" required autoComplete="username" hint="You sign in with it. TestDeck sends no email." {...bind('email')} />
            <PasswordField label="Password" autoComplete="new-password" hint={PASSWORD_HINT} {...bind('password')} />
            <PasswordField label="Repeat password" autoComplete="new-password" {...bind('repeat')} />
            {!linkedSetupCode && <TextField className="sm:col-span-2" label="Setup code" required autoComplete="off" hint="Shown in the window where you started TestDeck. It proves that you are at that computer." {...bind('code')} />}
          </fieldset>
        </div>
        <Button variant="primary" type="submit" busy={busy} disabled={browser === undefined} className="w-full sm:w-auto sm:justify-self-start">{data ? 'Create account and copy the data' : 'Create account'}</Button>
      </AuthForm>
    </AuthShell>
  );
}
