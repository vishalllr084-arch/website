import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, ChevronsUpDown } from 'lucide-react';
import { IconButton } from './Button';
import { Select } from './Fields';

const compare = (a, b) => {
  if (a == null || a === '') return b == null || b === '' ? 0 : 1; // blanks last
  if (b == null || b === '') return -1;
  return typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b), undefined, { numeric: true });
};

/**
 * columns: [{ key, label, render?(row), sort?(row) | false, align?: 'right', className?, pin?: 'start' | 'end' }]
 * pin keeps a column in view while the others scroll sideways. On phones only 'start' does, there is no room for both. dense fits many columns in little space.
 * selection: { selected: string[], onChange(ids) } adds checkboxes.
 */
export function DataTable({ columns, rows, rowKey = 'id', onRowClick, selection, initialSort, empty, pageSize: initialSize = 10, caption, dense }) {
  const [sort, setSort] = useState(initialSort || null); // { key, desc }
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(initialSize);

  const sorted = useMemo(() => {
    const column = sort && columns.find((c) => c.key === sort.key);
    if (!column) return rows;
    const value = column.sort || ((r) => r[column.key]);
    return [...rows].sort((a, b) => compare(value(a), value(b)) * (sort.desc ? -1 : 1));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- columns are rebuilt on every render
  }, [rows, sort]);

  const pages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const current = Math.min(page, pages - 1); // stays valid when filters shrink the list
  const visible = sorted.slice(current * pageSize, (current + 1) * pageSize);

  if (!rows.length) return empty;
  const pad = dense ? 'px-2.5' : 'px-3';
  // The background of the row, so what scrolls under a pinned column is hidden.
  const pinned = (c) => (c.pin === 'end' ? 'bg-inherit sm:sticky sm:right-0 sm:z-1' : c.pin === 'start' ? 'sticky left-0 z-1 bg-inherit' : '');

  const ids = visible.map((r) => r[rowKey]);
  const allSelected = selection && ids.every((id) => selection.selected.includes(id));
  const someSelected = selection && ids.some((id) => selection.selected.includes(id));
  const toggle = (id, on) => selection.onChange(on ? [...selection.selected, id] : selection.selected.filter((x) => x !== id));

  return (
    <>
      <div className="relative overflow-x-auto">
        <table className="w-full border-collapse text-left">
          {caption && <caption className="sr-only">{caption}</caption>}
          <thead className="border-b text-[0.8125rem] text-muted">
            <tr className="bg-surface">
              {selection && (
                <th className="w-10 py-0 pl-5">
                  <input
                    type="checkbox" className="align-middle" aria-label="Select all on this page" checked={allSelected}
                    ref={(el) => { if (el) el.indeterminate = someSelected && !allSelected; }}
                    onChange={(e) => selection.onChange(e.target.checked ? [...new Set([...selection.selected, ...ids])] : selection.selected.filter((x) => !ids.includes(x)))}
                  />
                </th>
              )}
              {columns.map((c) => {
                const active = sort?.key === c.key;
                const Icon = active ? (sort.desc ? ArrowDown : ArrowUp) : ChevronsUpDown;
                return (
                  <th key={c.key} aria-sort={active ? (sort.desc ? 'descending' : 'ascending') : undefined} className={`h-10 ${pad} font-semibold first:pl-5 last:pr-5 ${dense ? 'py-1.5 align-bottom leading-tight' : 'py-0 whitespace-nowrap'} ${c.align === 'right' ? 'text-right' : ''} ${pinned(c)}`}>
                    {c.sort === false ? c.label : (
                      <button type="button" className={`inline-flex items-center gap-1 hover:text-ink ${c.align === 'right' ? 'text-right' : 'text-left'} ${active ? 'text-ink' : ''}`} onClick={() => setSort({ key: c.key, desc: active ? !sort.desc : false })}>
                        {c.label}{(active || !dense) && <Icon size={13} className={`shrink-0 ${active ? '' : 'opacity-50'}`} aria-hidden />}
                      </button>
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {visible.map((row) => {
              const id = row[rowKey];
              const isSelected = selection?.selected.includes(id);
              return (
                <tr
                  key={id} className={`${isSelected ? 'bg-[color-mix(in_srgb,var(--brand)_7%,var(--surface))]' : 'bg-surface hover:bg-sunken'} ${onRowClick ? 'cursor-pointer' : ''}`}
                  onClick={onRowClick && ((e) => { if (!e.target.closest('a,button,input,select,label,dialog')) onRowClick(row); })}
                >
                  {selection && <td className="w-10 py-3 pl-5"><input type="checkbox" className="align-middle" aria-label={`Select ${id}`} checked={isSelected} onChange={(e) => toggle(id, e.target.checked)} /></td>}
                  {columns.map((c) => <td key={c.key} className={`${pad} ${dense ? 'py-2.5' : 'py-3'} first:pl-5 last:pr-5 ${c.align === 'right' ? 'text-right tabular-nums' : ''} ${pinned(c)} ${c.className || ''}`}>{c.render ? c.render(row) : row[c.key]}</td>)}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {sorted.length > 10 && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t px-5 py-2.5 text-muted">
          <label className="flex items-center gap-2">Rows per page
            <Select value={pageSize} onChange={(v) => { setPageSize(Number(v)); setPage(0); }} options={['10', '25', '50', '100']} className="!min-h-8 !w-auto !py-0.5" />
          </label>
          <div className="flex items-center gap-2">
            <span>{current * pageSize + 1} to {Math.min(sorted.length, (current + 1) * pageSize)} of {sorted.length}</span>
            <IconButton icon={ChevronLeft} label="Previous page" disabled={current === 0} onClick={() => setPage(current - 1)} />
            <IconButton icon={ChevronRight} label="Next page" disabled={current >= pages - 1} onClick={() => setPage(current + 1)} />
          </div>
        </div>
      )}
    </>
  );
}
