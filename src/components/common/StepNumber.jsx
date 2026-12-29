/** Marks the position of a test step. Screen readers hear "Step 2". */
export function StepNumber({ n }) {
  return <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-tint text-[0.8125rem] font-bold text-tint-ink tabular-nums"><span className="sr-only">Step </span>{n}</span>;
}
