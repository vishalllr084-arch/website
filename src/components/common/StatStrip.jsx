/** Headline numbers in one strip, like QuickViews but only to read. items: [{ label, value, note }] */
export function StatStrip({ items }) {
  return (
    <dl className="panel grid grid-cols-2 overflow-hidden lg:grid-cols-4">
      {items.map(({ label, value, note }) => (
        <div key={label} className="flex flex-col px-5 py-4 shadow-[1px_1px_0_var(--line)]">
          <dt className="font-medium text-muted">{label}</dt>
          <dd><span className="mt-0.5 block text-2xl leading-8 font-bold tracking-tight">{value}</span><span className="block text-[0.8125rem] text-muted">{note}</span></dd>
        </div>
      ))}
    </dl>
  );
}
