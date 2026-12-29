const WIDTHS = { 4: 'lg:grid-cols-4', 5: 'sm:grid-cols-3 lg:grid-cols-5', 6: 'sm:grid-cols-3 lg:grid-cols-6' };

/** Headline numbers that are also filters. Selecting the active one again shows everything. items: [{ id, label, icon, count }] */
export function QuickViews({ items, value, onChange }) {
  return (
    <div role="group" aria-label="Quick views" className={`panel mb-5 grid grid-cols-2 overflow-hidden ${WIDTHS[items.length] || ''}`}>
      {items.map(({ id, label, icon: Icon, count }) => {
        const on = value === id;
        return (
          <button key={id} type="button" aria-pressed={on} onClick={() => onChange(on ? '' : id)} className={`relative px-5 py-3.5 text-left shadow-[1px_1px_0_var(--line)] -outline-offset-2 transition-colors ${on ? 'bg-tint' : 'hover:bg-sunken'}`}>
            <span className={`block text-2xl leading-8 font-bold tracking-tight ${count ? '' : 'text-muted'}`}>{count}</span>
            <span className={`mt-0.5 flex items-center gap-1.5 font-medium ${on ? 'text-brand' : 'text-muted'}`}><Icon size={15} className="shrink-0" aria-hidden /><span className="truncate">{label}</span></span>
            {on && <span className="absolute inset-x-0 bottom-0 h-0.5 bg-brand" />}
          </button>
        );
      })}
    </div>
  );
}
