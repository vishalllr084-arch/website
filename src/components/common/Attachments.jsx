import { useRef, useState } from 'react';
import { Download, FileText, Paperclip, Trash2 } from 'lucide-react';
import { MAX_FILE_MB } from '../../utils/constants';
import { readAttachment } from '../../utils/files';
import { fileSize } from '../../utils/format';
import { useAction } from '../../hooks/useApp';
import { Button, IconButton } from './Button';
import { Modal } from './Overlay';

/** Leave out onChange for a read-only list. */
export function Attachments({ value = [], onChange, label = 'Attach files' }) {
  const input = useRef(null);
  const [preview, setPreview] = useState(null);
  const [run, busy] = useAction();
  const add = (files) => run(async () => { onChange([...value, ...(await Promise.all([...files].map(readAttachment)))]); });
  const isImage = (f) => f.type.startsWith('image/');
  return (
    <div>
      {value.length > 0 && (
        <ul className="mb-3 grid gap-2 sm:grid-cols-2">
          {value.map((f) => (
            <li key={f.id} className="flex items-center gap-3 rounded-lg border p-2">
              {isImage(f)
                ? <button type="button" onClick={() => setPreview(f)} aria-label={`View ${f.name}`}><img src={f.dataUrl} alt="" className="size-10 rounded object-cover" /></button>
                : <span className="grid size-10 place-items-center rounded bg-sunken text-muted"><FileText size={18} aria-hidden /></span>}
              <span className="min-w-0 flex-1"><span className="block truncate font-semibold" title={f.name}>{f.name}</span><span className="text-muted">{fileSize(f.size)}</span></span>
              <a href={f.dataUrl} download={f.name} aria-label={`Download ${f.name}`} className="grid size-8 place-items-center rounded-lg text-muted hover:bg-ink/5"><Download size={16} aria-hidden /></a>
              {onChange && <IconButton icon={Trash2} label={`Remove ${f.name}`} onClick={() => onChange(value.filter((x) => x.id !== f.id))} />}
            </li>
          ))}
        </ul>
      )}
      {onChange ? (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-dashed !border-line-strong p-3" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); add(e.dataTransfer.files); }}>
          <Button icon={Paperclip} busy={busy} onClick={() => input.current.click()}>{label}</Button>
          <span className="text-muted">Or drop files here. Up to {MAX_FILE_MB} MB each.</span>
          <input ref={input} type="file" multiple hidden aria-label={label} onChange={(e) => { add(e.target.files); e.target.value = ''; }} />
        </div>
      ) : !value.length && <p className="text-muted">No files attached.</p>}
      {preview && <Modal size="xl" title={preview.name} onClose={() => setPreview(null)}><img src={preview.dataUrl} alt={preview.name} className="mx-auto max-h-[70vh] rounded" /></Modal>}
    </div>
  );
}
