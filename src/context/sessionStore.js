import { create } from 'zustand';
import { API_MODE } from '../services/api';
import { onSignedOut, request } from '../services/api/request';

/** With the TestDeck server people sign in. Without it, data stays in the browser and there is nobody to sign in. */
export const SIGN_IN = API_MODE === 'http';

/** The setup code in the link that `npm start` shows. Taken out of the address, so it does not stay in the history. */
export const linkedSetupCode = (() => {
  const params = new URLSearchParams(window.location.search);
  const code = params.get('setup') || '';
  if (code && SIGN_IN) {
    params.delete('setup');
    window.history.replaceState(null, '', window.location.pathname + (params.size ? `?${params}` : ''));
  }
  return code;
})();

const tabs = SIGN_IN && 'BroadcastChannel' in window ? new BroadcastChannel('tcms-session') : null;

/**
 * status: checking | error | setup | signed-out | change-password | ready.
 * ended: the session stopped while someone was working. The page stays as it is until they sign in again.
 */
export const useSession = create((set, get) => ({
  status: SIGN_IN ? 'checking' : 'ready',
  userId: null,
  ended: false,
  error: '',
  async check() {
    try {
      const { state, userId = null } = await request('/session');
      if (state === 'signed-out' && get().status === 'ready') set({ ended: true });
      else set({ status: state, userId, ended: false, error: '' });
    } catch (e) {
      if (get().status !== 'ready') set({ status: 'error', error: e.message });
    }
  },
}));

export async function signIn(email, password) {
  await request('/session', { method: 'POST', body: { email, password } });
  await useSession.getState().check();
  tabs?.postMessage('changed');
}

export async function signOut() {
  await request('/session', { method: 'DELETE' });
  useSession.setState({ status: 'signed-out', userId: null, ended: false });
  tabs?.postMessage('signed-out');
}

/** values: { name, email, password, userId, data }. Returns notes about data that could not be kept. */
export const setUp = (code, values) => request('/setup', { method: 'POST', body: values, headers: { 'X-Setup-Code': code } });

export const changePassword = (current, next) => request('/password', { method: 'POST', body: { current, next } });
export const listSessions = () => request('/sessions');
export const signOutElsewhere = () => request('/sessions', { method: 'DELETE' });

/** For the people who manage users. */
export const listAccounts = () => request('/accounts');
export const listSecurityEvents = () => request('/security-events');
export const newTemporaryPassword = (userId) => request(`/accounts/${encodeURIComponent(userId)}/password`, { method: 'POST' });

if (SIGN_IN) {
  onSignedOut(() => { if (useSession.getState().status === 'ready') useSession.setState({ ended: true }); });
  // Another tab signed in or out.
  if (tabs) {
    tabs.onmessage = ({ data }) => {
      if (data === 'signed-out') useSession.setState({ status: 'signed-out', userId: null, ended: false });
      else useSession.getState().check();
    };
  }
}
