import { DEFECT_DONE, RESULT_STATUSES, RUN_STATUSES } from './constants';
import { dayKey } from './format';

/** Counts per status plus the two headline ratios. Works for test cases and for runs. */
export function summarize(items) {
  const counts = Object.fromEntries(RUN_STATUSES.map((s) => [s, 0]));
  items.forEach((item) => { counts[item.status] = (counts[item.status] || 0) + 1; });
  const executed = counts.Pass + counts.Fail + counts.Blocked;
  return {
    total: items.length,
    counts,
    executed,
    progress: items.length ? (executed / items.length) * 100 : 0,
    passRate: executed ? (counts.Pass / executed) * 100 : null, // null = nothing executed yet
  };
}

export const isOpenDefect = (defect) => !DEFECT_DONE.includes(defect.status);

/** Every recorded result, flattened out of the run histories. */
export function attemptsOf(runs) {
  return runs.flatMap((run) =>
    run.history
      .filter((h) => RESULT_STATUSES.includes(h.status))
      .map((h) => ({ ...h, run, caseId: run.caseId, cycleId: run.cycleId })),
  );
}

export function resultsPerDay(attempts, days) {
  const map = new Map(days.map((d) => [d, { day: d, Pass: 0, Fail: 0, Blocked: 0 }]));
  attempts.forEach((a) => {
    const row = map.get(dayKey(a.at));
    if (row) row[a.status] += 1;
  });
  return [...map.values()];
}

/** Opened vs closed defects per day, from each defect's status history. */
export function defectFlow(defects, days) {
  const map = new Map(days.map((d) => [d, { day: d, Opened: 0, Closed: 0 }]));
  defects.forEach((d) => {
    const opened = map.get(dayKey(d.createdAt));
    if (opened) opened.Opened += 1;
    if (!isOpenDefect(d) && d.closedAt) {
      const closed = map.get(dayKey(d.closedAt));
      if (closed) closed.Closed += 1;
    }
  });
  return [...map.values()];
}

export function groupBy(items, getKey) {
  const map = new Map();
  items.forEach((item) => {
    const key = getKey(item);
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(item);
  });
  return map;
}
