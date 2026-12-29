import { DEFAULT_ROLES } from '../utils/constants.js';

// The starting module list. Change it in Settings, Modules.
const MODULES = {
  Login: ['Sign in', 'Password reset', 'Session'],
  'Employee Management': ['Profile', 'Onboarding', 'Documents'],
  'Store Dashboard': ['Sales widgets', 'Alerts', 'Filters'],
  Forecast: ['Sales forecast', 'Overrides', 'Events'],
  'Labor Management': ['Overtime', 'Breaks', 'Labor cost'],
  Scheduling: ['Shift editor', 'Publishing', 'Shift swap'],
  Reports: ['Export', 'Scheduled reports', 'Filters'],
  Settings: ['Store profile', 'Notifications', 'Access'],
};

export const FIRST_ADMIN = { name: 'Admin', email: 'admin@example.com' };
/** Marks a database that has no sample records, so the clean-up never looks at it. */
export const NO_SAMPLES = { id: 'sampleData', removed: true };

/** What a new, empty installation starts with: one admin, the roles and the modules. */
export function buildSeed() {
  return {
    meta: [{ id: 'settings', modules: MODULES }, { id: 'counters', users: 101 }, NO_SAMPLES],
    roles: DEFAULT_ROLES.map((r) => ({ ...r })),
    users: [{ id: 'U-101', ...FIRST_ADMIN, role: 'Admin', status: 'Active', createdAt: new Date().toISOString() }],
  };
}
