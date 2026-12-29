import { useState } from 'react';
import { Navigate, Outlet, ScrollRestoration, useNavigation } from 'react-router-dom';
import { SIGN_IN } from '../../context/sessionStore';
import { useUi } from '../../context/uiStore';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';

export default function AppLayout() {
  const [open, setOpen] = useState(false);
  const loading = useNavigation().state === 'loading';
  const loggedOut = useUi((s) => s.loggedOut);
  if (loggedOut && !SIGN_IN) return <Navigate to="/logged-out" replace />;
  return (
    <div className="flex min-h-dvh">
      <a href="#main" className="sr-only z-50 rounded-lg bg-brand px-3 py-2 text-on-brand focus:not-sr-only focus:fixed focus:top-2 focus:left-2">Skip to content</a>
      <Sidebar open={open} onClose={() => setOpen(false)} />
      <div className="min-w-0 flex-1">
        <Topbar onMenu={() => setOpen(true)} />
        <main id="main" tabIndex={-1} aria-busy={loading} className={`mx-auto max-w-[110rem] px-4 py-6 outline-none transition-opacity sm:px-6 lg:px-8 lg:pt-8 lg:pb-7 ${loading ? 'opacity-60' : ''}`}><Outlet /></main>
      </div>
      <ScrollRestoration getKey={(location) => location.pathname} />
    </div>
  );
}
