import { StatusBadge, StatusBar } from '../common/Status';
import { StepNumber } from '../common/StepNumber';

/**
 * Logging in as a test case: each step gets its result while the form is filled in. Hidden from screen readers, because the form says the same.
 * steps: [{ action, expected, status }]
 */
export function TestRun({ name, steps }) {
  const current = steps.findIndex((s) => s.status !== 'Pass');
  const passed = steps.filter((s) => s.status === 'Pass').length;
  return (
    <div aria-hidden className="m-3 hidden place-items-center overflow-hidden rounded-[1.125rem] bg-(--stage) p-10 lg:grid">
      <div className="relative w-full max-w-md">
        <span className="absolute inset-0 rotate-6 rounded-xl bg-white/12" />
        <span className="absolute inset-0 -rotate-3 rounded-xl bg-white/20" />
        <div className="float relative overflow-hidden">
          <div className="px-6 pt-5 pb-4">
            <p className="text-lg font-bold tracking-tight">{name}</p>
            <p className="text-muted">This test runs while you fill in the form.</p>
          </div>
          <ol className="divide-y divide-line border-y">
            {steps.map(({ action, expected, status }, i) => (
              <li key={action} className={`flex items-start gap-3.5 px-6 py-4 transition-colors ${i === current ? 'bg-sunken' : ''}`}>
                <StepNumber n={i + 1} />
                <div className="min-w-0 flex-1 pt-0.5"><p className="font-semibold">{action}</p><p className="break-words text-muted">{expected}</p></div>
                <span key={status} className="modal-in pt-0.5"><StatusBadge status={status} /></span>
              </li>
            ))}
          </ol>
          <div className="px-6 py-4"><StatusBar items={steps} /><p className="mt-2 text-muted tabular-nums">{passed} of {steps.length} steps passed</p></div>
        </div>
      </div>
    </div>
  );
}
