import { useState } from 'react';
import { Bell, Bug, CheckCheck, FolderKanban, ListChecks, Mail, MailOpen, MessageSquare, PlayCircle, Trash2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button, IconButton } from '../../components/common/Button';
import { EmptyState } from '../../components/common/Feedback';
import { PageHeader, Tabs } from '../../components/common/Page';
import { useMyNotifications } from '../../components/layout/useUnread';
import { useAction } from '../../hooks/useApp';
import { deleteNotifications, setRead } from '../../services/notifications';
import { timeAgo } from '../../utils/format';

const ICONS = { defect: Bug, execution: PlayCircle, testCase: ListChecks, comment: MessageSquare, project: FolderKanban };

export default function Notifications() {
  const mine = useMyNotifications();
  const unread = mine.filter((n) => !n.read);
  const [tab, setTab] = useState('all');
  const [run, busy] = useAction();
  const navigate = useNavigate();
  const shown = tab === 'unread' ? unread : mine;
  const read = mine.filter((n) => n.read);
  return (
    <>
      <PageHeader
        title="Notifications" description="Assignments, failures and changes that concern you."
        actions={(
          <>
            {read.length > 0 && <Button icon={Trash2} busy={busy} onClick={() => run(() => deleteNotifications(read.map((n) => n.id)), 'Read notifications deleted')}>Delete read</Button>}
            {unread.length > 0 && <Button icon={CheckCheck} busy={busy} onClick={() => run(() => setRead(unread.map((n) => n.id)), 'All marked as read')}>Mark all as read</Button>}
          </>
        )}
      />
      <div className="panel overflow-hidden">
        <Tabs className="px-5" value={tab} onChange={setTab} tabs={[{ id: 'all', label: 'All', count: mine.length }, { id: 'unread', label: 'Unread', count: unread.length }]} />
        {!shown.length && <EmptyState icon={Bell} title={tab === 'unread' ? 'You are up to date' : 'No notifications yet'}>You are told when work is assigned to you, a test fails, a defect moves or someone comments.</EmptyState>}
        <ul className="divide-y divide-line">
          {shown.map((n) => {
            const Icon = ICONS[n.type] || Bell;
            return (
              <li key={n.id} className={`flex items-center gap-3 px-5 py-3.5 ${n.read ? '' : 'bg-brand/5'}`}>
                <span className={`grid size-9 shrink-0 place-items-center rounded-lg ${n.read ? 'bg-ink/6 text-muted' : 'bg-tint text-tint-ink'}`}><Icon size={18} aria-hidden /></span>
                <button type="button" className="min-w-0 flex-1 text-left" onClick={() => { run(() => setRead([n.id])); navigate(n.link); }}>
                  <span className={n.read ? '' : 'font-bold'}>{n.title}</span>
                  <span className="block truncate text-muted">{n.body}</span>
                </button>
                <span className="text-muted max-sm:hidden">{timeAgo(n.createdAt)}</span>
                <IconButton icon={n.read ? Mail : MailOpen} label={n.read ? 'Mark as unread' : 'Mark as read'} onClick={() => run(() => setRead([n.id], !n.read))} />
                <IconButton icon={Trash2} label="Delete notification" onClick={() => run(() => deleteNotifications([n.id]))} />
              </li>
            );
          })}
        </ul>
      </div>
    </>
  );
}
