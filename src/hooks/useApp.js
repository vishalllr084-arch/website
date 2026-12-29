import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useBlocker, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useShallow } from 'zustand/react/shallow';
import { can, currentUser, useData } from '../context/dataStore';
import { useSession } from '../context/sessionStore';
import { toast, useUi } from '../context/uiStore';
import { seesAllProjects } from '../utils/access';
import { ROLES } from '../utils/constants';
import { validate } from '../utils/validate';

export function useCurrentUser() {
  useUi((s) => s.userId); // re-render when the person changes
  useSession((s) => s.userId);
  return useData((s) => currentUser(s));
}

export function useCan() {
  const user = useCurrentUser();
  const roles = useData((s) => s.roles);
  return useCallback((permission) => can({ roles }, user, permission), [roles, user]);
}

/** Every role: the built-in ones first, then the ones that were added. */
export function useRoles() {
  const roles = useData((s) => s.roles);
  return useMemo(() => {
    const place = (r) => (ROLES.includes(r.id) ? ROLES.indexOf(r.id) : ROLES.length);
    return [...roles].sort((a, b) => place(a) - place(b) || a.id.localeCompare(b.id));
  }, [roles]);
}

/** Records the current user may see. By default also narrowed to the project chosen in the top bar. */
export function useScope({ allProjects = false } = {}) {
  const user = useCurrentUser();
  const projectId = useUi((s) => s.projectId);
  const data = useData(useShallow((s) => ({ roles: s.roles, projects: s.projects, suites: s.suites, testCases: s.testCases, cycles: s.cycles, runs: s.runs, defects: s.defects })));
  return useMemo(() => {
    const accessible = data.projects.filter((p) => seesAllProjects(data.roles, user) || p.memberIds.includes(user.id));
    const filter = !allProjects && accessible.some((p) => p.id === projectId) ? projectId : '';
    const projects = filter ? accessible.filter((p) => p.id === filter) : accessible;
    const ids = new Set(projects.map((p) => p.id));
    const inScope = (r) => ids.has(r.projectId);
    return {
      accessible, projects, projectId: filter,
      suites: data.suites.filter(inScope), cases: data.testCases.filter(inScope), cycles: data.cycles.filter(inScope),
      runs: data.runs.filter(inScope), defects: data.defects.filter(inScope),
    };
  }, [data, user, projectId, allProjects]);
}

/** Each test case's run in the newest cycle that is still open: Map of case ID to run. */
export function useOpenRuns({ cycles, runs }) {
  return useMemo(() => {
    const open = new Map(cycles.filter((c) => c.status !== 'Completed').map((c) => [c.id, c.createdAt]));
    const newest = new Map();
    runs.filter((r) => open.has(r.cycleId)).forEach((r) => {
      const other = newest.get(r.caseId);
      if (!other || open.get(r.cycleId) > open.get(other.cycleId)) newest.set(r.caseId, r);
    });
    return newest;
  }, [cycles, runs]);
}

/** Turns IDs into names. */
export function useLookup() {
  const users = useData((s) => s.users);
  const projects = useData((s) => s.projects);
  const suites = useData((s) => s.suites);
  return useMemo(() => {
    const maps = [users, projects, suites].map((list) => new Map(list.map((r) => [r.id, r])));
    return {
      user: (id) => maps[0].get(id),
      userName: (id) => maps[0].get(id)?.name || 'Unassigned',
      projectName: (id) => maps[1].get(id)?.name || 'Deleted project',
      suiteName: (id) => maps[2].get(id)?.name || 'No suite',
    };
  }, [users, projects, suites]);
}

export const useModules = () => useData((s) => s.meta.find((m) => m.id === 'settings')?.modules) || {};

/** Active members of a project as select options. `keep` stays listed even if they have left. */
export function useMembers(projectId, keep) {
  const users = useData((s) => s.users);
  const project = useData((s) => s.projects.find((p) => p.id === projectId));
  return useMemo(() => users
    .filter((u) => u.id === keep || (u.status === 'Active' && u.role !== 'Viewer' && project?.memberIds.includes(u.id)))
    .map((u) => ({ value: u.id, label: u.name })), [users, project, keep]);
}

/** run(work, message): shows progress, then a success or error message. Resolves to undefined on failure. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const run = useCallback(async (work, message) => {
    setBusy(true);
    try {
      const result = await work();
      if (message) toast(typeof message === 'function' ? message(result) : message);
      return result ?? true;
    } catch (e) {
      toast(e.message || 'Something went wrong. Try again.', 'error');
      return undefined;
    } finally {
      setBusy(false);
    }
  }, []);
  return [run, busy];
}

/** Form state with validation. Errors show after the first submit attempt, then update while typing. */
export function useForm(initial, schema) {
  const [values, setValues] = useState(initial);
  const [submitted, setSubmitted] = useState(false);
  const errors = useMemo(() => (submitted ? validate(values, schema) : {}), [submitted, values, schema]);
  const set = useCallback((field, value) => setValues((v) => ({ ...v, [field]: value })), []);
  const bind = (field) => ({ value: values[field] ?? '', onChange: (v) => set(field, v), error: errors[field] });
  const check = () => {
    setSubmitted(true);
    const ok = !Object.keys(validate(values, schema)).length;
    if (!ok) setTimeout(() => document.querySelector('[aria-invalid="true"]')?.focus(), 0);
    return ok;
  };
  return { values, setValues, set, bind, errors, check };
}

/** Warns before leaving the page with unsaved changes. */
export function useUnsavedGuard(dirty) {
  const saved = useRef(false);
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && !saved.current && currentLocation.pathname !== nextLocation.pathname);
  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (e) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  return [blocker, () => { saved.current = true; }];
}

/** Filters kept in the URL, so they survive a reload and can be shared as a link. */
export function useUrlFilters(keys) {
  const [params, setParams] = useSearchParams();
  const signature = keys.map((k) => params.get(k) || '').join('\u0000');
  // eslint-disable-next-line react-hooks/exhaustive-deps -- signature stands in for params
  const filters = useMemo(() => Object.fromEntries(keys.map((k) => [k, params.get(k) || ''])), [signature]);
  const setFilter = (patch) => setParams((prev) => {
    const next = new URLSearchParams(prev);
    Object.entries(patch).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
    return next;
  }, { replace: true });
  const clear = () => setFilter(Object.fromEntries(keys.map((k) => [k, ''])));
  return { filters, setFilter, clear, activeCount: keys.filter((k) => k !== 'q' && filters[k]).length };
}

/** Opens a page's create form when the person arrived from the Create menu. */
export function useCreateIntent(open) {
  const location = useLocation();
  const navigate = useNavigate();
  const wanted = !!location.state?.create;
  useEffect(() => {
    if (!wanted) return;
    open();
    // Forget the request, so a reload does not open the form again.
    navigate({ pathname: location.pathname, search: location.search }, { replace: true, state: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per request
  }, [wanted]);
}

export function useTitle(title) {
  useEffect(() => { document.title = title ? `${title} | TestDeck` : 'TestDeck'; }, [title]);
}
