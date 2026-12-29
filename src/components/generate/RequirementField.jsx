import { useId, useRef } from 'react';
import { FileUp, MessageSquareText, Ruler, UserCheck } from 'lucide-react';
import { REQUIREMENT_FILES } from '../../services/ai';
import { Button } from '../common/Button';

/** Short requirements that show how much detail helps. Selecting one fills in the text. */
const EXAMPLES = [
  { label: 'User story', text: 'As an employee I clock in on the time clock with a four digit PIN, so that my hours are recorded.\n\nAfter three wrong PINs the time clock is locked for five minutes and shows “Too many attempts”.\nA manager can unlock it earlier with their own PIN.' },
  { label: 'Acceptance criteria', text: 'Given a signed-in manager on the schedule page\nWhen they publish a shift for an employee who already works at that time\nThen the shift is not published, and the page shows “This employee is already scheduled”.\n\nA shift is between 30 minutes and 16 hours long. Employees can see the schedule but cannot publish it.' },
  { label: 'Release note', text: 'Shift notes: employees can add a note of up to 250 characters when they clock out. Notes are optional. Managers see them on the timesheet and can reply. An employee can change a note until the timesheet is approved.' },
];

const HELPFUL = [
  { icon: Ruler, title: 'Limits', text: 'Lengths, amounts and times, such as “three wrong PINs” or “up to 250 characters”.' },
  { icon: UserCheck, title: 'Roles', text: 'Who may do it, and who may not.' },
  { icon: MessageSquareText, title: 'Messages', text: 'What people see when it works and when it is refused.' },
];

/** The text that the test cases are written from. limit: the most characters the AI service reads, when it is known. */
export function RequirementField({ value, onChange, onFile, busy, limit }) {
  const id = useId();
  const fileInput = useRef(null);
  const length = value.trim().length;
  const over = limit && length > limit;
  return (
    <section className="panel flex min-w-0 flex-col">
      <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-4 pb-3">
        <h2 className="text-base font-bold">What should be tested?</h2>
        <Button size="sm" icon={FileUp} busy={busy} onClick={() => fileInput.current.click()}>Open a file</Button>
        <input ref={fileInput} type="file" hidden aria-label="Requirement file" accept={REQUIREMENT_FILES} onChange={(e) => { onFile(e.target.files[0]); e.target.value = ''; }} />
      </div>
      <div className="flex flex-1 flex-col px-5 pb-5">
        <label htmlFor={id} className="mb-1.5 block font-semibold">Requirement<span className="text-fail" aria-hidden> *</span></label>
        <div className="input !flex min-h-64 flex-1 flex-col !p-0 focus-within:!border-brand focus-within:shadow-[0_0_0_3px_color-mix(in_srgb,var(--brand)_22%,transparent)]">
          <textarea
            id={id} aria-required aria-describedby={`${id}-note`} value={value} onChange={(e) => onChange(e.target.value)}
            placeholder="Paste a user story, acceptance criteria or a release note, or describe what to test in your own words."
            className="block w-full flex-1 resize-none bg-transparent px-4 py-3.5 text-[0.9375rem] leading-relaxed outline-none"
          />
          <div className="flex min-h-11 flex-wrap items-center gap-x-1 gap-y-1 border-t px-2 py-1.5">
            {value ? <Button size="sm" variant="ghost" onClick={() => onChange('')}>Clear text</Button> : (
              <>
                <span className="px-2 text-[0.8125rem] text-muted">Start from an example:</span>
                {EXAMPLES.map(({ label, text }) => <Button key={label} size="sm" variant="ghost" className="!text-brand" onClick={() => onChange(text)}>{label}</Button>)}
              </>
            )}
            {limit && <span className={`ml-auto px-2 text-[0.8125rem] tabular-nums ${over ? 'font-semibold text-fail' : 'text-muted'}`}>{length.toLocaleString()} of {limit.toLocaleString()} characters</span>}
          </div>
        </div>
        <div id={`${id}-note`} className="mt-5">
          <p className="font-semibold">Good to mention<span className="font-normal text-muted">, because what is missing is guessed or left out</span></p>
          <ul className="mt-3 grid gap-x-6 gap-y-3 sm:grid-cols-3">
            {HELPFUL.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex items-start gap-2.5"><Icon size={18} className="mt-0.5 shrink-0 text-brand" aria-hidden /><span><span className="block font-semibold">{title}</span><span className="block text-[0.8125rem] text-muted">{text}</span></span></li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
