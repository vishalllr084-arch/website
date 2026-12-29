import { createBrowserRouter } from 'react-router-dom';
import { SearchX } from 'lucide-react';
import { Button } from '../components/common/Button';
import { EmptyState, PageLoader, PageNotLoaded, RouteError } from '../components/common/Feedback';
import AppLayout from '../components/layout/AppLayout';
import { SIGN_IN } from '../context/sessionStore';

// Each page is its own bundle, downloaded on first visit.
// The router shows nothing at all for a page that did not load, not even its errorElement, so a message takes its place.
const lazyPage = (load) => async () => {
  try {
    const { default: Component } = await load();
    if (Component) return { Component };
  } catch (e) { console.error(e); }
  return { Component: PageNotLoaded };
};
const page = (path, load) => ({ path, lazy: lazyPage(load), errorElement: <RouteError /> });

export const router = createBrowserRouter([{
  path: '/', Component: AppLayout, errorElement: <RouteError />, hydrateFallbackElement: <PageLoader />,
  children: [
    { index: true, lazy: lazyPage(() => import('../pages/Dashboard/Dashboard')), errorElement: <RouteError /> },
    page('projects', () => import('../pages/Projects/Projects')),
    page('projects/:id', () => import('../pages/Projects/ProjectDetail')),
    page('suites', () => import('../pages/TestSuites/TestSuites')),
    page('suites/:id', () => import('../pages/TestSuites/SuiteDetail')),
    page('enhancements', () => import('../pages/Enhancements/Enhancements')),
    page('cases', () => import('../pages/TestCases/TestCases')),
    page('cases/new', () => import('../pages/TestCases/CaseEditor')),
    page('cases/:id', () => import('../pages/TestCases/CaseDetail')),
    page('cases/:id/edit', () => import('../pages/TestCases/CaseEditor')),
    page('import', () => import('../pages/TestCases/ImportCases')),
    page('generate', () => import('../pages/Generate/GenerateCases')),
    page('automation', () => import('../pages/Automation/Automation')),
    page('automation/import', () => import('../pages/Automation/ImportResults')),
    page('execution', () => import('../pages/Execution/Execution')),
    page('execution/:cycleId', () => import('../pages/Execution/CycleDetail')),
    page('execution/:cycleId/run/:runId', () => import('../pages/Execution/RunTest')),
    page('defects', () => import('../pages/Defects/Defects')),
    page('defects/:id', () => import('../pages/Defects/DefectDetail')),
    page('reports', () => import('../pages/Reports/Reports')),
    page('users', () => import('../pages/Users/Users')),
    page('notifications', () => import('../pages/Notifications/Notifications')),
    page('settings', () => import('../pages/Settings/Settings')),
    { path: '*', element: <EmptyState icon={SearchX} title="Page not found" action={<Button variant="primary" to="/">Go to dashboard</Button>}>The address may be mistyped, or the page was removed.</EmptyState> },
  ],
}, ...(SIGN_IN ? [] : [{ ...page('/logged-out', () => import('../pages/Auth/LoggedOut')), hydrateFallbackElement: <PageLoader /> }])]);
