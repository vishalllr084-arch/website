import { attemptsOf, groupBy } from './metrics';

const key = (text) => String(text || '').trim().toLowerCase().replace(/\s+/g, ' ');

/** The test case IDs in the name of an automated test: "TC-12", "[TC-12]", "tc_012" or "TC12". */
export function idsInName(name) {
  return [...new Set([...String(name).matchAll(/(?<![a-z0-9])tc[-_ ]?0*(\d+)(?!\d)/gi)].map((m) => `TC-${m[1]}`))];
}

/**
 * Finds the test case of each automated test. Returns a list as long as tests, each { caseIds, how }.
 * how: 'id' (its ID is in the name) | 'linked' (the name was linked before) | 'name' (the same name) | '' (nothing found)
 */
export function matchTests(tests, cases) {
  const byId = new Map(cases.map((c) => [c.id, c]));
  const byRef = groupBy(cases.filter((c) => c.automationRef), (c) => key(c.automationRef));
  const byName = groupBy(cases, (c) => key(c.name));
  return tests.map((t) => {
    const ids = idsInName(t.name).filter((id) => byId.has(id));
    if (ids.length) return { caseIds: ids, how: 'id' };
    const linked = byRef.get(key(t.name));
    if (linked) return { caseIds: linked.map((c) => c.id), how: 'linked' };
    const same = byName.get(key(t.name));
    return same?.length === 1 ? { caseIds: [same[0].id], how: 'name' } : { caseIds: [], how: '' }; // two cases with this name: a person has to choose
  });
}

const WORST = ['Fail', 'Pass', 'Skipped'];

/**
 * One result per test case. When several automated tests belong to a test case, it failed if one of them failed.
 * matches: { caseIds } per test. Returns [{ caseId, status, comment, seconds, names }]
 */
export function combineResults(tests, matches) {
  const groups = new Map();
  matches.forEach(({ caseIds }, i) => caseIds.forEach((id) => { if (!groups.has(id)) groups.set(id, []); groups.get(id).push(tests[i]); }));
  return [...groups].map(([caseId, list]) => {
    const status = WORST.find((s) => list.some((t) => t.status === s));
    const failed = list.filter((t) => t.status === 'Fail');
    return {
      caseId, status, seconds: Math.round(list.reduce((sum, t) => sum + t.seconds, 0) * 10) / 10, names: list.map((t) => t.name),
      comment: failed.map((t) => (list.length > 1 ? `${t.name}: ${t.message}` : t.message)).join('\n\n').slice(0, 4000),
    };
  });
}

/* ---------- What to automate first ---------- */

/** Test cases nobody has decided about, the ones that repay a script soonest first. Each has the reasons for its place. */
export function automationCandidates(cases, runs) {
  const attempts = groupBy(attemptsOf(runs), (a) => a.caseId);
  return cases.filter((c) => !c.automation).map((c) => {
    const results = (attempts.get(c.id) || []).sort((a, b) => a.at.localeCompare(b.at));
    const reasons = [];
    let score = 0;
    const add = (points, reason) => { score += points; if (reason) reasons.push(reason); };
    if (results.length > 1) add(Math.min(results.length, 6), `Run ${results.length} times by hand`);
    if (['Regression', 'Smoke', 'API'].includes(c.type)) add(3, `${c.type} test`);
    if (['P0', 'P1'].includes(c.priority)) add(2, `Priority ${c.priority}`);
    if (c.importance === 'Critical') add(2, 'Critical');
    if (results.length && results.slice(-2).every((r) => r.status === 'Pass')) add(1, 'Passes, so the feature is stable');
    if (!c.steps.length || c.steps.some((s) => !s.expected)) add(-3); // a script needs something to check
    return { ...c, score, reasons };
  }).filter((c) => c.score >= 3).sort((a, b) => b.score - a.score || a.priority.localeCompare(b.priority));
}

/** Counts for the headline numbers. Test cases that stay manual are left out of the share. */
export function automationStats(cases) {
  const count = (state) => cases.filter((c) => (c.automation || '') === state).length;
  const [automated, planned, manual] = ['Automated', 'To automate', 'Manual only'].map(count);
  const possible = cases.length - manual;
  return { automated, planned, manual, undecided: count(''), possible, share: possible ? (automated / possible) * 100 : null };
}
