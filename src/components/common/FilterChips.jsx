import { X } from 'lucide-react';

/** The filters in use, each with a button to remove it. chips: [[key, label, value]]; without a value there is no chip. */
export function FilterChips({ chips, onRemove, onClear }) {
  const shown = chips.filter(([, , value]) => value);
  if (!shown.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 border-b px-5 py-2.5">
      {shown.map(([key, label, value]) => (
        <button key={key} type="button" aria-label={`Remove filter ${label}: ${value}`} onClick={() => onRemove(key)} className="inline-flex h-7 max-w-full items-center gap-1.5 rounded-full bg-tint px-3 text-[0.8125rem] font-medium text-tint-ink hover:bg-brand/18">
          <span className="truncate">{label}: {value}</span><X size={14} className="shrink-0" aria-hidden />
        </button>
      ))}
      <button type="button" className="link" onClick={onClear}>Clear all</button>
    </div>
  );
}
