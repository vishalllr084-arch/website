import { create } from 'zustand';
import { persist } from 'zustand/middleware';

const media = window.matchMedia('(prefers-color-scheme: dark)');

/** Preferences that belong to this browser: theme, who is using it, and the project filter. */
export const useUi = create(persist(
  (set) => ({
    theme: 'system',
    userId: 'U-101',
    loggedOut: false, // only without the server, which keeps its own sessions
    projectId: '', // '' = all projects
    railCollapsed: false,
    projectView: 'cards', // or 'table'
    defectView: 'list', // or 'board'
    savedViews: [], // [{ id, page, userId, name, filters }]
    setTheme: (theme) => set({ theme }),
    setUserId: (userId) => set({ userId, projectId: '', loggedOut: false }),
    logOut: () => set({ loggedOut: true }),
    setProjectId: (projectId) => set({ projectId }),
    setProjectView: (projectView) => set({ projectView }),
    setDefectView: (defectView) => set({ defectView }),
    setSavedViews: (savedViews) => set({ savedViews }),
    toggleRail: () => set((s) => ({ railCollapsed: !s.railCollapsed })),
  }),
  { name: 'tcms-ui' },
));

export const isDark = (theme) => theme === 'dark' || (theme === 'system' && media.matches);
/** For data-theme on menus that open from the navy frame: they look like the page, not like the frame. */
export const usePageTheme = () => useUi((s) => (isDark(s.theme) ? 'dark' : 'light'));
const applyTheme = () => { document.documentElement.dataset.theme = isDark(useUi.getState().theme) ? 'dark' : 'light'; };
useUi.subscribe(applyTheme);
media.addEventListener('change', () => useUi.setState({})); // everything that depends on the theme looks again
applyTheme();

let toastId = 0;
export const useToasts = create((set) => ({
  toasts: [],
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}));

export function toast(message, tone = 'success') {
  const id = ++toastId;
  useToasts.setState((s) => ({ toasts: [...s.toasts.slice(-3), { id, message, tone }] }));
  setTimeout(() => useToasts.getState().dismiss(id), tone === 'error' ? 8000 : 4000);
}
