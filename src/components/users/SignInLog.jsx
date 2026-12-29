import { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { listSecurityEvents } from '../../context/sessionStore';
import { useLookup } from '../../hooks/useApp';
import { describeBrowser, formatDateTime } from '../../utils/format';
import { DataTable } from '../common/DataTable';
import { EmptyState, ErrorPanel, PageLoader } from '../common/Feedback';

const EVENTS = {
  'set-up': 'Set up TestDeck', 'signed-in': 'Signed in', 'signed-out': 'Signed out', 'sign-in-failed': 'Sign-in failed', 'password-changed': 'Changed their password',
  'password-reset': 'Got a temporary password', 'signed-out-elsewhere': 'Signed out other devices', 'data-restored': 'Restored a backup', 'data-deleted': 'Deleted all data',
};

/** Who signed in, who failed to, and who changed passwords. The latest 1,000 events. */
export function SignInLog() {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');
  const { user, userName } = useLookup();
  const load = () => { setError(''); listSecurityEvents().then(setRows, (e) => setError(e.message)); };
  useEffect(load, []);
  if (error) return <ErrorPanel title="The sign-in log could not be loaded" message={error} onRetry={load} />;
  if (!rows) return <PageLoader />;
  const who = (e) => (user(e.userId) ? userName(e.userId) : e.email || 'Unknown');
  const columns = [
    { key: 'at', label: 'When', className: 'whitespace-nowrap', render: (e) => formatDateTime(e.at) },
    { key: 'who', label: 'Who', className: 'min-w-44', sort: who, render: (e) => <>{who(e)}{user(e.userId) ? '' : <span className="block text-muted">No such account</span>}</> },
    { key: 'type', label: 'What', className: 'min-w-44', sort: (e) => EVENTS[e.type] || e.type, render: (e) => <>{EVENTS[e.type] || e.type}{e.byUserId && e.byUserId !== e.userId && <span className="block text-muted">by {userName(e.byUserId)}</span>}</> },
    { key: 'device', label: 'Browser', className: 'whitespace-nowrap', sort: (e) => describeBrowser(e.userAgent), render: (e) => describeBrowser(e.userAgent) },
  ];
  return <DataTable caption="Sign-in log" rows={rows} columns={columns} pageSize={25} initialSort={{ key: 'at', desc: true }} empty={<EmptyState icon={ShieldCheck} title="Nothing yet" />} />;
}
