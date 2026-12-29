import { BarChart3, Bell, Bot, Bug, FolderKanban, Layers, LayoutDashboard, ListChecks, PlayCircle, Rocket, Settings, Sparkles, Upload, Users } from 'lucide-react';

/** The sidebar, grouped by stage of work: plan the tests, run them, review the results. */
export const NAV_GROUPS = [
  { items: [{ to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true }] },
  {
    label: 'Plan',
    items: [
      { to: '/projects', label: 'Projects', icon: FolderKanban },
      { to: '/suites', label: 'Test Suites', icon: Layers },
      { to: '/enhancements', label: 'Enhancements', icon: Rocket },
      { to: '/cases', label: 'Test Cases', icon: ListChecks },
      { to: '/import', label: 'Import Test Cases', icon: Upload, permission: 'cases.edit' },
      { to: '/generate', label: 'Generate Test Cases', icon: Sparkles, permission: 'cases.edit' },
    ],
  },
  {
    label: 'Run',
    items: [
      { to: '/execution', label: 'Test Execution', icon: PlayCircle },
      { to: '/automation', label: 'Automation', icon: Bot },
      { to: '/defects', label: 'Defect Management', icon: Bug },
    ],
  },
  { label: 'Review', items: [{ to: '/reports', label: 'Test Reports', icon: BarChart3 }] },
  {
    label: 'Workspace',
    items: [
      { to: '/users', label: 'User Management', icon: Users },
      { to: '/notifications', label: 'Notifications', icon: Bell },
      { to: '/settings', label: 'Settings', icon: Settings },
    ],
  },
];

const ITEMS = NAV_GROUPS.flatMap((g) => g.items);
/** The entry of the sidebar that an address belongs to. */
export const moduleOf = (path) => ITEMS.find((i) => (i.end ? path === i.to : path === i.to || path.startsWith(`${i.to}/`)));
