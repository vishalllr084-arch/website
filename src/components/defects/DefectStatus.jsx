import { useState } from 'react';
import { ListTodo, UserCheck, UserMinus, UserRound } from 'lucide-react';
import { useData } from '../../context/dataStore';
import { useAction, useCan, useCurrentUser, useForm, useLookup, useMembers, useScope } from '../../hooks/useApp';
import { updateDefects } from '../../services/defects';
import { moveDefects } from '../../services/executions';
import { DEFECT_FLOW, DEFECT_STATUSES, REJECT_REASONS, ROOT_CAUSES } from '../../utils/constants';
import { plural } from '../../utils/format';
import { choose, required } from '../../utils/validate';
import { SelectField, TextArea, TextField } from '../common/Fields';
import { FormModal } from '../common/Overlay';
import { Menu } from '../common/Page';
import { Person, StatePill } from '../common/Status';

const SCHEMAS = {
  Reopened: { note: required('why it is reopened') },
  Rejected: { rejectReason: choose('a reason'), duplicateOf: (v, all) => (all.rejectReason === 'Duplicate' && !v ? 'Choose the original defect' : undefined) },
};
const NOTES = { Fixed: 'What was changed', Retest: 'Note for the tester', Rejected: 'Explanation', Reopened: 'Why is it reopened?' };

function MoveDialog({ defects, status, tests, busy, onClose, onSave }) {
  const { defects: all } = useScope({ allProjects: true });
  const first = defects.length === 1 ? defects[0] : {};
  const { values, bind, check } = useForm({ note: '', fixedIn: first.fixedIn || '', rootCause: first.rootCause || '', rejectReason: '', duplicateOf: '' }, SCHEMAS[status] || {});
  const [retest, setRetest] = useState(true);
  const originals = all.filter((d) => d.projectId === defects[0].projectId && !defects.some((x) => x.id === d.id)).map((d) => ({ value: d.id, label: `${d.id} ${d.title}` }));
  const submit = () => {
    if (!check()) return;
    const { note, fixedIn, rootCause, rejectReason, duplicateOf } = values;
    // With several defects, a field left empty keeps what each of them has.
    const fix = Object.fromEntries(Object.entries({ fixedIn: fixedIn.trim(), rootCause }).filter(([, v]) => v || defects.length === 1));
    onSave({ note: note.trim(), ...(status === 'Fixed' && fix), ...(status === 'Rejected' && { rejectReason, duplicateOf: rejectReason === 'Duplicate' ? duplicateOf : null }) }, tests.length > 0 && retest);
  };
  return (
    <FormModal title={`Move ${defects.length === 1 ? first.id : plural(defects.length, 'defect')} to ${status}`} submitLabel={`Move to ${status}`} busy={busy} onClose={onClose} onSubmit={submit}>
      <div className="grid gap-4 sm:grid-cols-2">
        {status === 'Fixed' && <><TextField label="Fixed in build" {...bind('fixedIn')} /><SelectField label="Root cause" placeholder="Not set" options={ROOT_CAUSES} {...bind('rootCause')} /></>}
        {status === 'Rejected' && <SelectField className="sm:col-span-2" label="Reason" required placeholder="Choose a reason" options={REJECT_REASONS} {...bind('rejectReason')} />}
        {status === 'Rejected' && values.rejectReason === 'Duplicate' && <SelectField className="sm:col-span-2" label="Duplicate of" required placeholder="Choose the original defect" options={originals} {...bind('duplicateOf')} />}
        <TextArea className="sm:col-span-2" label={NOTES[status]} required={status === 'Reopened'} {...bind('note')} />
        {tests.length > 0 && (
          <label className="flex cursor-pointer items-start gap-3 sm:col-span-2">
            <input type="checkbox" className="mt-0.5" checked={retest} onChange={(e) => setRetest(e.target.checked)} />
            <span>Also mark {tests.length === 1 ? tests[0] : plural(tests.length, 'linked test case')} as Retest<span className="block text-muted">The tester sees it in the test cycle and runs it again.</span></span>
          </label>
        )}
      </div>
    </FormModal>
  );
}

/** start(defects, status) moves the defects that may go there, and asks for details first where the status needs them. Render `dialog`. */
export function useDefectMove(onDone) {
  const can = useCan();
  const [asking, setAsking] = useState(null); // { defects, status, tests }
  const [run, busy] = useAction();
  const save = async (defects, status, details, retest) => {
    const done = await run(() => moveDefects(defects.map((d) => d.id), status, details, retest), `${defects.length === 1 ? defects[0].id : plural(defects.length, 'defect')} moved to ${status}`);
    if (done) { setAsking(null); onDone?.(); }
  };
  const start = (defects, status) => {
    const able = defects.filter((d) => DEFECT_FLOW[d.status].includes(status));
    if (!able.length || busy) return;
    const linked = new Set(able.map((d) => d.caseId));
    const tests = status === 'Retest' && can('execution.run') ? useData.getState().testCases.filter((c) => linked.has(c.id) && c.status !== 'Retest').map((c) => c.id) : [];
    if (['Fixed', 'Rejected', 'Reopened'].includes(status) || tests.length) setAsking({ defects: able, status, tests });
    else save(able, status);
  };
  return { start, busy, dialog: asking && <MoveDialog {...asking} busy={busy} onClose={() => setAsking(null)} onSave={(details, retest) => save(asking.defects, asking.status, details, retest)} /> };
}

/** The status of a defect, as a menu with the next steps of the workflow. */
export function DefectStatusMenu({ defect: d }) {
  const editable = useCan()('defects.edit');
  const { start, busy, dialog } = useDefectMove();
  if (!editable) return <StatePill>{d.status}</StatePill>;
  return (
    <>
      <Menu button={{ content: <StatePill>{d.status}</StatePill>, ariaLabel: `Change status of ${d.id}, now ${d.status}` }} items={DEFECT_FLOW[d.status].map((s) => ({ label: s, disabled: busy, onClick: () => start([d], s) }))} />
      {dialog}
    </>
  );
}

/** Moves several defects at once. A status that only some of them can move to says how many. */
export function BulkDefectStatusMenu({ defects, onDone }) {
  const { start, busy, dialog } = useDefectMove(onDone);
  const able = (s) => defects.filter((d) => DEFECT_FLOW[d.status].includes(s)).length;
  return (
    <>
      <Menu button={{ label: 'Change status', icon: ListTodo }} items={DEFECT_STATUSES.map((s) => ({ label: able(s) === defects.length ? s : `${s} (${able(s)} of ${defects.length})`, disabled: busy, hidden: !able(s), onClick: () => start(defects, s) }))} />
      {dialog}
    </>
  );
}

/** The person a defect is assigned to, as a menu to change it. */
export function DefectAssignMenu({ defect: d }) {
  const editable = useCan()('defects.edit');
  const me = useCurrentUser();
  const { user } = useLookup();
  const members = useMembers(d.projectId);
  const [run, busy] = useAction();
  const person = user(d.assignedTo);
  if (!editable) return <Person user={person} />;
  const assign = (id, name) => run(() => updateDefects([d.id], { assignedTo: id }), id ? `${d.id} assigned to ${name}` : `${d.id} is unassigned`);
  const others = members.filter((m) => m.value !== d.assignedTo && m.value !== me.id);
  return (
    <Menu
      button={{ content: <Person user={person} />, ariaLabel: `Assign ${d.id}, now ${person?.name || 'unassigned'}` }}
      items={[
        { label: 'Assign to me', icon: UserCheck, disabled: busy, hidden: d.assignedTo === me.id || !members.some((m) => m.value === me.id), onClick: () => assign(me.id, me.name) },
        ...others.map((m) => ({ label: m.label, icon: UserRound, disabled: busy, onClick: () => assign(m.value, m.label) })),
        { label: 'Unassign', icon: UserMinus, disabled: busy, hidden: !d.assignedTo, onClick: () => assign(null) },
        { label: 'No active project members', icon: UserRound, disabled: true, hidden: members.length > 0 || !!d.assignedTo, onClick: () => {} },
      ]}
    />
  );
}
