import { useState } from 'react';
import { Bookmark, BookmarkPlus, ListFilter, Settings2, Trash2 } from 'lucide-react';
import { toast, useUi } from '../../context/uiStore';
import { useCurrentUser } from '../../hooks/useApp';
import { uid } from '../../utils/format';
import { Button, IconButton } from './Button';
import { TextField } from './Fields';
import { FormModal, Modal } from './Overlay';
import { Menu } from './Page';

/** Filters that a person named, to use again. They stay in this browser. page: 'cases' | 'defects' */
export function SavedViews({ page, keys, filters, setFilter }) {
  const me = useCurrentUser().id;
  const all = useUi((s) => s.savedViews);
  const setViews = useUi((s) => s.setSavedViews);
  const [dialog, setDialog] = useState(''); // 'save' | 'manage'
  const [name, setName] = useState('');
  const mine = all.filter((v) => v.page === page && v.userId === me);
  const active = Object.fromEntries(keys.filter((k) => filters[k]).map((k) => [k, filters[k]]));
  const same = (v) => keys.every((k) => (v.filters[k] || '') === (filters[k] || ''));
  const current = mine.find(same);

  const save = () => {
    const title = name.trim();
    if (!title) return;
    const others = all.filter((v) => !(v.page === page && v.userId === me && v.name.toLowerCase() === title.toLowerCase())); // the same name replaces it
    setViews([...others, { id: uid(), page, userId: me, name: title, filters: active }]);
    toast(`View “${title}” saved`);
    setDialog('');
  };
  return (
    <>
      <Menu
        button={{ label: <span className="max-w-36 truncate">{current?.name || 'Views'}</span>, icon: Bookmark, ariaLabel: 'Saved views' }}
        items={[
          ...mine.map((v) => ({ label: v.name, icon: ListFilter, onClick: () => setFilter(Object.fromEntries(keys.map((k) => [k, v.filters[k] || '']))) })),
          { label: 'Save these filters as a view', icon: BookmarkPlus, disabled: !Object.keys(active).length || !!current, onClick: () => { setName(''); setDialog('save'); } },
          { label: 'Manage views', icon: Settings2, hidden: !mine.length, onClick: () => setDialog('manage') },
        ]}
      />
      {dialog === 'save' && (
        <FormModal size="sm" title="Save view" submitLabel="Save view" onClose={() => setDialog('')} onSubmit={save}>
          <TextField label="Name" required autoFocus value={name} onChange={setName} placeholder="Critical and not executed" hint="Keeps the search and filters you see now. Only you see it, in this browser." />
        </FormModal>
      )}
      {dialog === 'manage' && (
        <Modal size="sm" title="Saved views" onClose={() => setDialog('')} footer={<Button onClick={() => setDialog('')}>Close</Button>}>
          {mine.length ? (
            <ul className="divide-y divide-line">
              {mine.map((v) => <li key={v.id} className="flex items-center gap-3 py-2"><span className="min-w-0 flex-1 break-words">{v.name}</span><IconButton icon={Trash2} label={`Delete view ${v.name}`} onClick={() => setViews(all.filter((x) => x.id !== v.id))} /></li>)}
            </ul>
          ) : <p className="text-muted">You have no saved views.</p>}
        </Modal>
      )}
    </>
  );
}
