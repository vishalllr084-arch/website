/**
 * An enhancement is a name on a test case, not a record of its own: it exists as long as a test case has it.
 * "Zip Clock" and "zip clock" are the same enhancement.
 */
export const enhancementKey = (name) => String(name || '').trim().toLowerCase();
export const enhancementLink = (name) => `/enhancements?name=${encodeURIComponent(name)}`;

/** [{ key, name, cases }], sorted by name. Test cases without an enhancement are left out. */
export function listEnhancements(cases) {
  const groups = new Map();
  cases.forEach((c) => {
    const key = enhancementKey(c.enhancement);
    if (!key) return;
    if (!groups.has(key)) groups.set(key, { key, name: c.enhancement.trim(), cases: [] });
    groups.get(key).cases.push(c);
  });
  return [...groups.values()].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
}

/** Names to suggest while typing. */
export const enhancementNames = (cases) => listEnhancements(cases).map((e) => e.name);

export const ENHANCEMENT_STATES = ['Not started', 'In Progress', 'Needs attention', 'All passed'];

/** Where an enhancement stands. stats comes from summarize(). */
export function enhancementState({ total, counts, executed }) {
  if (counts.Fail || counts.Blocked) return 'Needs attention';
  if (!executed && !counts['In Progress'] && !counts.Retest) return 'Not started';
  return counts.Pass && counts.Pass + counts.Skipped === total ? 'All passed' : 'In Progress';
}
