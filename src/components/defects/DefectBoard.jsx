import { useState } from 'react';
import { useCan } from '../../hooks/useApp';
import { DEFECT_FLOW, DEFECT_STATUSES, IMPORTANCE } from '../../utils/constants';
import { plural } from '../../utils/format';
import { Tag } from '../common/Status';
import { DefectAssignMenu, DefectStatusMenu, useDefectMove } from './DefectStatus';
import { DueDate } from './DueDate';
import { RetestHint } from './RetestHint';

const FIRST = 20; // cards per column until someone asks for more
const urgent = (a, b) => IMPORTANCE.indexOf(a.severity) - IMPORTANCE.indexOf(b.severity) || a.priority.localeCompare(b.priority) || b.createdAt.localeCompare(a.createdAt);

function Card({ defect: d, latest, renderLink, draggable, onDrag }) {
  return (
    <li
      draggable={draggable} onDragStart={(e) => { e.dataTransfer.setData('text/plain', d.id); e.dataTransfer.effectAllowed = 'move'; onDrag(d); }} onDragEnd={() => onDrag(null)}
      className={`rounded-lg border bg-surface p-3 shadow-card ${draggable ? 'cursor-grab active:cursor-grabbing' : ''}`}
    >
      <div className="flex items-center justify-between gap-2 text-muted"><span>{d.id}</span><DefectStatusMenu defect={d} /></div>
      <p className="mt-1.5 break-words">{renderLink(d)}</p>
      <p className="truncate text-muted">{d.module}</p>
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1"><Tag>{d.severity}</Tag><span>{d.priority}</span><DueDate defect={d} empty={null} /></div>
      <RetestHint defect={d} latest={latest} />
      <div className="mt-2 border-t pt-2"><DefectAssignMenu defect={d} /></div>
    </li>
  );
}

/** One column per status. Cards can be dragged to the next steps of the workflow; the menu on a card does the same. */
export function DefectBoard({ defects, latest, renderLink }) {
  const editable = useCan()('defects.edit');
  const { start, dialog } = useDefectMove();
  const [dragged, setDragged] = useState(null);
  const [over, setOver] = useState('');
  const [full, setFull] = useState([]); // columns that show every card
  return (
    <>
      <div className="flex gap-3 overflow-x-auto bg-sunken p-4">
        {DEFECT_STATUSES.map((status) => {
          const cards = defects.filter((d) => d.status === status).sort(urgent);
          const shown = full.includes(status) ? cards : cards.slice(0, FIRST);
          const allowed = dragged && DEFECT_FLOW[dragged.status].includes(status);
          return (
            <section
              key={status} aria-label={`${status}, ${plural(cards.length, 'defect')}`}
              onDragOver={(e) => { if (allowed) { e.preventDefault(); setOver(status); } }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOver(''); }}
              onDrop={(e) => { if (!allowed) return; e.preventDefault(); setOver(''); start([dragged], status); setDragged(null); }}
              className={`w-64 shrink-0 rounded-xl border-2 border-dashed p-1.5 transition-colors ${allowed ? (over === status ? '!border-brand bg-brand/10' : '!border-brand/40') : '!border-transparent'} ${dragged && !allowed && dragged.status !== status ? 'opacity-50' : ''}`}
            >
              <h2 className="mb-2 flex items-center justify-between px-1 font-semibold"><Tag>{status}</Tag><span className="rounded-full bg-ink/7 px-2 text-xs leading-5">{cards.length}</span></h2>
              <ul className="min-h-16 space-y-2">{shown.map((d) => <Card key={d.id} defect={d} latest={latest} renderLink={renderLink} draggable={editable} onDrag={setDragged} />)}</ul>
              {cards.length > shown.length && <button type="button" className="link mt-2 px-1" onClick={() => setFull((f) => [...f, status])}>Show {cards.length - shown.length} more</button>}
            </section>
          );
        })}
      </div>
      {dialog}
    </>
  );
}
