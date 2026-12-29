import { useEffect } from 'react';
import { RouterProvider } from 'react-router-dom';
import { ErrorBoundary, ErrorPanel, PageLoader, Toasts } from './components/common/Feedback';
import { SIGN_IN, useSession } from './context/sessionStore'; // before the router, because it cleans the address
import { useData } from './context/dataStore';
import { ChangePassword } from './pages/Auth/ChangePassword';
import { Setup } from './pages/Auth/Setup';
import { SignIn, SignInAgain } from './pages/Auth/SignIn';
import { router } from './routes/router';

function Workspace() {
  const { status, error, load } = useData();
  useEffect(() => { load(); }, [load]);
  if (status === 'loading') return <PageLoader label="Loading your workspace" />;
  if (status === 'error') return <ErrorPanel title="Your workspace could not be loaded" message={error} onRetry={load} />;
  return <RouterProvider router={router} />;
}

/** Asks people to sign in when TestDeck uses the server. */
function SignedIn() {
  const { status, userId, ended, error, check } = useSession();
  const address = useData((s) => s.users.find((u) => u.id === userId)?.email);
  useEffect(() => { check(); }, [check]);
  if (status === 'checking') return <PageLoader label="Connecting to TestDeck" />;
  if (status === 'error') return <ErrorPanel title="TestDeck cannot reach its server" message={error} onRetry={check} />;
  if (status === 'setup') return <Setup />;
  if (status === 'change-password') return <ChangePassword />;
  if (status === 'signed-out') return <SignIn />;
  return <><Workspace key={userId} />{ended && <SignInAgain address={address} />}</>;
}

export default function App() {
  return <ErrorBoundary>{SIGN_IN ? <SignedIn /> : <Workspace />}<Toasts /></ErrorBoundary>;
}
