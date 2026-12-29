import { useMemo, useState } from 'react';
import { Send, Trash2 } from 'lucide-react';
import { useData } from '../../context/dataStore';
import { useAction, useCan, useCurrentUser, useLookup } from '../../hooks/useApp';
import { addComment, deleteComment } from '../../services/comments';
import { timeAgo } from '../../utils/format';
import { Button, IconButton } from './Button';
import { TextArea } from './Fields';
import { Avatar } from './Status';

export function Comments({ entity, entityId }) {
  const all = useData((s) => s.comments);
  const comments = useMemo(() => all.filter((c) => c.entityId === entityId).sort((a, b) => a.createdAt.localeCompare(b.createdAt)), [all, entityId]);
  const { userName } = useLookup();
  const me = useCurrentUser();
  const can = useCan();
  const [text, setText] = useState('');
  const [run, busy] = useAction();
  const post = async () => { if (await run(() => addComment(entity, entityId, text.trim()))) setText(''); };
  return (
    <div>
      {!comments.length && <p className="mb-3 text-muted">No comments yet.</p>}
      <ul className="space-y-4">
        {comments.map((c) => (
          <li key={c.id} className="flex gap-3">
            <Avatar name={userName(c.userId)} size="size-8 text-xs" />
            <div className="min-w-0 flex-1">
              <p><span className="font-semibold">{userName(c.userId)}</span> <span className="text-muted">{timeAgo(c.createdAt)}</span></p>
              <p className="break-words whitespace-pre-line">{c.text}</p>
            </div>
            {(c.userId === me.id || me.role === 'Admin') && <IconButton icon={Trash2} label="Delete comment" onClick={() => run(() => deleteComment(c.id), 'Comment deleted')} />}
          </li>
        ))}
      </ul>
      {can('comments.create') && (
        <div className="mt-4">
          <TextArea label="Add a comment" rows={2} value={text} onChange={setText} />
          <Button className="mt-2" icon={Send} disabled={!text.trim()} busy={busy} onClick={post}>Post comment</Button>
        </div>
      )}
    </div>
  );
}
